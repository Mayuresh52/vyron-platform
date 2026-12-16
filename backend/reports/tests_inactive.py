from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from attendance.models import Attendance
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class InactiveListTests(TestCase):
    URL = "/api/reports/member-list/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}"
        )

    def sub(self, member, start, end):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00",
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
        )

    def visit(self, member, offset):
        return Attendance.objects.create(
            gym=member.gym, member=member, date=self.today + timedelta(days=offset)
        )

    def ids(self, **params):
        response = self.client.get(self.URL, {"group": "inactive", **params})
        self.assertEqual(response.status_code, 200)
        return [r["member"] for r in response.json()["results"]]

    def test_only_running_plans_without_a_recent_visit(self):
        long_gone, never, recent, expired, no_plan = (self.member(n) for n in range(1, 6))
        for m in (long_gone, never, recent):
            self.sub(m, -5, 24)
        self.sub(expired, -60, -31)
        self.visit(long_gone, -20)
        self.visit(recent, -2)
        self.assertEqual(set(self.ids()), {long_gone.id, never.id})

    def test_longest_absent_comes_first(self):
        a, b = self.member(1), self.member(2)
        for m in (a, b):
            self.sub(m, -5, 24)
        self.visit(a, -20)
        self.visit(b, -40)
        self.assertEqual(self.ids(), [b.id, a.id])

    def test_absent_days_parameter(self):
        m = self.member(1)
        self.sub(m, -5, 24)
        self.visit(m, -5)
        self.assertEqual(self.ids(), [])
        self.assertEqual(self.ids(absent_days=3), [m.id])
        response = self.client.get(self.URL, {"group": "inactive", "absent_days": "x"})
        self.assertEqual(response.status_code, 400)

    def test_list_matches_the_dashboard_card_number(self):
        for n in range(1, 5):
            m = self.member(n)
            self.sub(m, -5, 24)
            if n % 2:
                self.visit(m, -20)
        self.member(9)  # no plan: in neither
        card = self.client.get("/api/reports/attendance/").json()["absent_count"]
        self.assertEqual(len(self.ids()), card)

    def test_other_gyms_and_roles(self):
        other = self.member(1, gym=self.gym_b)
        self.sub(other, -5, 24)
        self.assertEqual(self.ids(), [])
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(
            self.client.get(self.URL, {"group": "inactive"}).status_code, 403
        )