from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings

CSRF = "/api/auth/csrf/"
LOGIN = "/api/auth/login/"
LOGOUT = "/api/auth/logout/"
ME = "/api/auth/me/"
PASSWORD = "Str0ng!Pass#2026"


def make_owner(email="owner@example.com", gym_name="Iron Works Gym"):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name="Owner")
    gym = Gym.objects.create(name=gym_name)
    GymSettings.objects.create(gym=gym)
    GymMembership.objects.create(user=user, gym=gym, role="owner")
    return user, gym


class AuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_login_returns_user_gym_and_role(self):
        user, gym = make_owner()
        response = self.client.post(LOGIN, {"email": "Owner@Example.com", "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["user"]["email"], "owner@example.com")
        self.assertEqual(body["gym"]["id"], gym.id)
        self.assertEqual(body["role"], "owner")
        self.assertNotIn("password", body["user"])

    def test_wrong_password_and_unknown_email_look_identical(self):
        make_owner()
        wrong = self.client.post(LOGIN, {"email": "owner@example.com", "password": "nope"}, format="json")
        unknown = self.client.post(LOGIN, {"email": "ghost@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(wrong.json(), unknown.json())

    def test_inactive_user_cannot_log_in(self):
        user, _ = make_owner()
        user.is_active = False
        user.save()
        response = self.client.post(LOGIN, {"email": user.email, "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_me_requires_login(self):
        response = self.client.get(ME)
        self.assertIn(response.status_code, (401, 403))

    def test_me_after_login_then_logout(self):
        make_owner()
        self.client.post(LOGIN, {"email": "owner@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(self.client.get(ME).status_code, 200)
        self.assertEqual(self.client.post(LOGOUT).status_code, 204)
        self.assertIn(self.client.get(ME).status_code, (401, 403))

    def test_me_only_shows_own_gym(self):
        _, gym_a = make_owner("a@example.com", "Gym A")
        _, gym_b = make_owner("b@example.com", "Gym B")
        self.client.post(LOGIN, {"email": "a@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(self.client.get(ME).json()["gym"]["id"], gym_a.id)

    def test_login_is_csrf_protected(self):
        make_owner()
        strict = APIClient(enforce_csrf_checks=True)
        data = {"email": "owner@example.com", "password": PASSWORD}
        # Without a token: rejected
        self.assertEqual(strict.post(LOGIN, data, format="json").status_code, 403)
        # With the cookie's token in the header: accepted
        strict.get(CSRF)
        token = strict.cookies["csrftoken"].value
        response = strict.post(LOGIN, data, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 200)