from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings

URL = "/api/auth/register-gym/"

VALID = {
    "full_name": "Rahul Patil",
    "email": "Rahul@Example.com",
    "phone": "9876543210",
    "password": "Str0ng!Pass#2026",
    "gym_name": "Iron Works Gym",
    "city": "Solapur",
    "state": "Maharashtra",
}


class GymRegistrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_registration_creates_everything(self):
        response = self.client.post(URL, VALID, format="json")
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email="rahul@example.com")
        gym = Gym.objects.get(name="Iron Works Gym")
        self.assertTrue(GymSettings.objects.filter(gym=gym).exists())
        self.assertEqual(GymMembership.objects.get(user=user, gym=gym).role, "owner")
        self.assertNotIn("password", response.json()["user"])

    def test_duplicate_email_rejected(self):
        self.client.post(URL, VALID, format="json")
        second = dict(VALID, gym_name="Other Gym", email="rahul@example.com")
        response = self.client.post(URL, second, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Gym.objects.count(), 1)

    def test_weak_password_rejected_and_nothing_created(self):
        response = self.client.post(URL, dict(VALID, password="12345678"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(Gym.objects.count(), 0)

    def test_client_cannot_choose_role(self):
        self.client.post(URL, dict(VALID, role="trainer"), format="json")
        self.assertEqual(GymMembership.objects.get().role, "owner")