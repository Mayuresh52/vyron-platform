from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class AbsentMeansActivePlanTests(TestCase):
    URL = "/api/reports/attendance/"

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

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00", is_cancelled=cancelled,
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
        )

    def absent_ids(self):
        body = self.client.get(self.URL).json()
        return {r["member"] for r in body["absent_members"]}, body["absent_count"]

    def test_only_members_with_a_running_plan_are_counted(self):
        running = self.member(1)
        self.sub(running, -5, 24)
        expired = self.member(2)
        self.sub(expired, -60, -31)
        self.member(3)  # never bought a plan
        cancelled = self.member(4)
        self.sub(cancelled, -5, 24, cancelled=True)
        starts_later = self.member(5)
        self.sub(starts_later, 3, 32)

        ids, count = self.absent_ids()
        self.assertEqual(ids, {running.id})
        self.assertEqual(count, 1)

    def test_plan_ending_today_still_counts(self):
        m = self.member(1)
        self.sub(m, -29, 0)
        self.assertEqual(self.absent_ids()[0], {m.id})

    def test_other_gyms_members_are_never_counted(self):
        other = self.member(1, gym=self.gym_b)
        self.sub(other, -5, 24)
        self.assertEqual(self.absent_ids(), (set(), 0))