from django.test import TestCase
from rest_framework.test import APIClient

from attendance.tests import make_gym, make_user
from members.models import Member


class MemberPassTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.other = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.client = APIClient()
        self.client.force_login(self.owner)

    def url(self, member):
        return f"/api/members/{member.id}/pass/"

    def login_as(self, email, role):
        client = APIClient()
        client.force_login(make_user(email, self.gym_a, role))
        return client

    def test_owner_gets_the_pass_code(self):
        response = self.client.get(self.url(self.member))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["code"], "GM-" + self.member.qr_token)
        self.assertEqual(body["full_name"], "Rahul Patil")
        self.assertEqual(body["gym_name"], "Gym A")

    def test_receptionist_is_allowed(self):
        client = self.login_as("desk@example.com", "receptionist")
        self.assertEqual(client.get(self.url(self.member)).status_code, 200)

    def test_trainer_and_anonymous_are_blocked(self):
        client = self.login_as("trainer@example.com", "trainer")
        self.assertEqual(client.get(self.url(self.member)).status_code, 403)
        self.assertIn(APIClient().get(self.url(self.member)).status_code, (401, 403))

    def test_member_of_another_gym_is_404(self):
        self.assertEqual(self.client.get(self.url(self.other)).status_code, 404)