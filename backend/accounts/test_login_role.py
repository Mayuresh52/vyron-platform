from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/auth/login/"
GENERIC = "Wrong login ID, password or role."


class LoginRoleTests(TestCase):
    def setUp(self):
        gym = Gym.objects.create(name="Gym A")
        GymSettings.objects.create(gym=gym)
        for role in ("owner", "receptionist", "trainer"):
            user = User.objects.create_user(
                email=f"{role}@example.com", password=PASSWORD, full_name=role
            )
            GymMembership.objects.create(user=user, gym=gym, role=role)
        self.client = APIClient()

    def login(self, email, role=None, password=PASSWORD):
        data = {"email": email, "password": password}
        if role is not None:
            data["role"] = role
        return self.client.post(URL, data, format="json")

    def test_correct_role_logs_in(self):
        for role in ("owner", "receptionist", "trainer"):
            response = self.login(f"{role}@example.com", role)
            self.assertEqual(response.status_code, 200, role)
            self.assertEqual(response.json()["role"], role)

    def test_wrong_role_is_refused_and_no_session_is_created(self):
        response = self.login("receptionist@example.com", "owner")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], GENERIC)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 403)

    def test_unknown_role_value_is_refused(self):
        for role in ("admin", "", "OWNER"):
            self.assertEqual(self.login("owner@example.com", role).status_code, 400, role)

    def test_wrong_password_gives_the_same_message_when_role_is_sent(self):
        response = self.login("owner@example.com", "owner", password="wrong")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], GENERIC)

    def test_role_is_still_optional(self):
        self.assertEqual(self.login("owner@example.com").status_code, 200)