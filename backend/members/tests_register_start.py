from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MembershipPlan
from reports.tests import make_gym, make_user

URL = "/api/members/register/"


class RegisterStartDateTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Annual", duration_days=365, price="9000.00"
        )
        self.client = APIClient()
        self.client.force_login(self.owner)
        self.today = gym_today(self.gym)

    def register(self, start=None, phone="9876543310"):
        body = {"member": {"full_name": "R1", "phone": phone}, "plan": self.plan.id}
        if start is not None:
            body["start_date"] = start
        return self.client.post(URL, body, format="json")

    def test_no_start_date_means_today(self):
        resp = self.register()
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.json()["subscription"]["start_date"], self.today.isoformat())

    def test_year_2222_is_refused_and_no_member_is_created(self):
        resp = self.register("2222-01-22")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("start_date", resp.json())
        self.assertEqual(Member.objects.filter(gym=self.gym).count(), 0)

    def test_the_edges_are_allowed(self):
        back = (self.today - timedelta(days=30)).isoformat()
        ahead = (self.today + timedelta(days=365)).isoformat()
        self.assertEqual(self.register(back, "9876543311").status_code, 201)
        self.assertEqual(self.register(ahead, "9876543312").status_code, 201)

    def test_just_outside_the_edges_is_refused(self):
        back = (self.today - timedelta(days=31)).isoformat()
        ahead = (self.today + timedelta(days=366)).isoformat()
        self.assertEqual(self.register(back, "9876543313").status_code, 400)
        self.assertEqual(self.register(ahead, "9876543314").status_code, 400)