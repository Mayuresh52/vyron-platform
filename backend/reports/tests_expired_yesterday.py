from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class ExpiredYesterdayListTests(TestCase):
    URL = "/api/reports/member-list/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n):
        return Member.objects.create(
            gym=self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}"
        )

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00", is_cancelled=cancelled,
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
        )

    def ids(self, **params):
        response = self.client.get(self.URL, {"group": "expired", **params})
        self.assertEqual(response.status_code, 200)
        return {r["member"] for r in response.json()["results"]}

    def build(self):
        a, b, c, d = (self.member(n) for n in range(1, 5))
        self.sub(a, -30, -1)          # ended yesterday
        self.sub(b, -31, -2)          # ended two days ago
        self.sub(c, -60, -1)          # ended yesterday ...
        self.sub(c, 0, 29)            # ... but renewed
        self.sub(d, -30, -1, cancelled=True)
        return a, b, c, d

    def test_only_plans_that_ended_that_many_days_ago(self):
        a, b, c, d = self.build()
        self.assertEqual(self.ids(ended_days_ago=1), {a.id})
        self.assertEqual(self.ids(ended_days_ago=2), {b.id})

    def test_list_matches_the_dashboard_number(self):
        self.build()
        renewals = self.client.get("/api/reports/renewals/").json()["recently_expired"]
        card = len([r for r in renewals if r["days_left"] == -1])
        self.assertEqual(len(self.ids(ended_days_ago=1)), card)

    def test_without_the_option_all_expired_and_bad_value_is_400(self):
        a, b, c, d = self.build()
        self.assertEqual(self.ids(), {a.id, b.id, d.id})  # d: cancelled plan only
        bad = self.client.get(self.URL, {"group": "expired", "ended_days_ago": "x"})
        self.assertEqual(bad.status_code, 400)