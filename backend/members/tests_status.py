from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class MemberStatusTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.today = gym_today(self.gym)
        self.client = APIClient()
        self.client.force_login(make_user("o@example.com", self.gym, "owner"))
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1500.00"
        )

    def member(self, gym, name, phone, ends_in=None):
        m = Member.objects.create(gym=gym, full_name=name, phone=phone)
        if ends_in is not None:
            end = self.today + timedelta(days=ends_in)
            plan = self.plan if gym == self.gym else MembershipPlan.objects.create(
                gym=gym, name="Monthly", duration_days=30, price="1500.00"
            )
            MemberSubscription.objects.create(
                gym=gym, member=m, plan=plan, plan_name="Monthly", price="1500.00",
                start_date=end - timedelta(days=29), end_date=end,
            )
        return m

    def names(self, status=""):
        url = f"/api/members/?status={status}" if status else "/api/members/"
        return sorted(r["full_name"] for r in self.client.get(url).json()["results"])

    def test_status_filters(self):
        self.member(self.gym, "A", "9000000001", ends_in=20)
        self.member(self.gym, "B", "9000000002", ends_in=3)
        self.member(self.gym, "C", "9000000003", ends_in=-5)
        self.member(self.gym, "D", "9000000004")
        self.assertEqual(self.names(), ["A", "B", "C", "D"])
        self.assertEqual(self.names("active"), ["A", "B"])
        self.assertEqual(self.names("expiring"), ["B"])
        self.assertEqual(self.names("expired"), ["C"])
        self.assertEqual(self.names("no_plan"), ["D"])

    def test_list_shows_current_plan(self):
        self.member(self.gym, "A", "9000000001", ends_in=20)
        self.member(self.gym, "D", "9000000004")
        rows = {r["full_name"]: r for r in self.client.get("/api/members/").json()["results"]}
        self.assertEqual(rows["A"]["current_subscription"]["plan_name"], "Monthly")
        self.assertEqual(rows["A"]["current_subscription"]["days_left"], 20)
        self.assertEqual(rows["A"]["current_subscription"]["status"], "active")
        self.assertIsNone(rows["D"]["current_subscription"])

    def test_other_gym_members_never_appear(self):
        other = make_gym("Gym B")
        self.member(other, "Secret", "9000000009", ends_in=3)
        self.member(self.gym, "A", "9000000001", ends_in=3)
        for status in ("", "active", "expiring"):
            self.assertNotIn("Secret", self.names(status))
            