from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class UpcomingTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.other = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1000.00"
        )
        self.client = APIClient()
        self.client.force_login(self.owner)
        self.today = gym_today(self.gym)

    def member(self, name, gym=None):
        gym = gym or self.gym
        n = Member.objects.count() + 1
        return Member.objects.create(gym=gym, full_name=name, phone=f"98765433{n:02d}")

    def sub(self, member, start_offset, days=30):
        start = self.today + timedelta(days=start_offset)
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=self.plan,
            plan_name="Monthly",
            price="1000.00",
            start_date=start,
            end_date=start + timedelta(days=days - 1),
        )

    def names(self, status):
        resp = self.client.get(f"/api/members/?status={status}")
        self.assertEqual(resp.status_code, 200)
        return sorted(r["full_name"] for r in resp.json()["results"])

    def test_a_future_only_plan_is_upcoming_and_nothing_else(self):
        karan = self.member("Karan")
        self.sub(karan, 400)
        self.assertEqual(self.names("upcoming"), ["Karan"])
        for other in ("active", "expired", "no_plan"):
            self.assertEqual(self.names(other), [])

    def test_a_running_plan_is_active_not_upcoming(self):
        self.sub(self.member("Aarti"), -5)
        self.assertEqual(self.names("active"), ["Aarti"])
        self.assertEqual(self.names("upcoming"), [])

    def test_expired_with_a_plan_booked_ahead_is_upcoming(self):
        m = self.member("Gap")
        self.sub(m, -60)  # ended 31 days ago
        self.sub(m, 10)
        self.assertEqual(self.names("upcoming"), ["Gap"])
        self.assertEqual(self.names("active"), [])

    def test_running_plus_a_future_plan_stays_active_only(self):
        m = self.member("Both")
        self.sub(m, -5)
        self.sub(m, 25)
        self.assertEqual(self.names("active"), ["Both"])
        self.assertEqual(self.names("upcoming"), [])

    def test_counts_include_upcoming(self):
        self.sub(self.member("Karan"), 400)
        self.sub(self.member("Aarti"), -5)
        data = self.client.get("/api/members/counts/").json()
        self.assertEqual(data["upcoming"], 1)
        self.assertEqual(data["active"], 1)
        self.assertEqual(data["all"], 2)

    def test_the_member_payload_says_upcoming_with_a_start_date(self):
        karan = self.member("Karan")
        s = self.sub(karan, 400)
        row = self.client.get("/api/members/").json()["results"][0]
        self.assertEqual(row["current_subscription"]["status"], "upcoming")
        self.assertEqual(row["current_subscription"]["start_date"], s.start_date.isoformat())

    def test_other_gyms_are_never_counted(self):
        self.sub(self.member("Theirs", gym=self.other), 400)
        self.assertEqual(self.names("upcoming"), [])
        self.assertEqual(self.client.get("/api/members/counts/").json()["upcoming"], 0)