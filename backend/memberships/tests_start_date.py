from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MembershipPlan
from reports.tests import make_gym, make_user


class StartDateLimitTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1000.00"
        )
        self.member = Member.objects.create(
            gym=self.gym, full_name="M1", phone="9876543301"
        )
        self.client = APIClient()
        self.client.force_login(self.owner)
        self.today = gym_today(self.gym)

    def renew(self, days_from_today=None):
        body = {"plan": self.plan.id}
        if days_from_today is not None:
            body["start_date"] = (self.today + timedelta(days=days_from_today)).isoformat()
        return self.client.post(f"/api/members/{self.member.id}/renew/", body, format="json")

    def test_no_start_date_means_today(self):
        self.assertEqual(self.renew().status_code, 201)

    def test_year_2222_is_refused(self):
        resp = self.client.post(
            f"/api/members/{self.member.id}/renew/",
            {"plan": self.plan.id, "start_date": "2222-01-22"},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("start_date", resp.json())

    def test_the_edges_are_allowed(self):
        self.assertEqual(self.renew(-30).status_code, 201)

    def test_365_days_ahead_is_allowed(self):
        self.assertEqual(self.renew(365).status_code, 201)

    def test_31_days_back_is_refused(self):
        self.assertEqual(self.renew(-31).status_code, 400)

    def test_366_days_ahead_is_refused(self):
        self.assertEqual(self.renew(366).status_code, 400)

    def test_the_subscriptions_endpoint_has_the_same_limit(self):
        resp = self.client.post(
            "/api/subscriptions/",
            {
                "member": self.member.id,
                "plan": self.plan.id,
                "start_date": "2222-01-22",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("start_date", resp.json())

    def test_automatic_renewal_after_a_long_plan_is_never_blocked(self):
        # Two plans booked far ahead: the second starts automatically after the first.
        self.assertEqual(self.renew(360).status_code, 201)
        self.assertEqual(self.renew().status_code, 201)