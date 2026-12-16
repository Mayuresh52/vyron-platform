import re

from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from reports.tests import make_gym, make_user

RESET = "/api/auth/password-reset/"
CONFIRM = "/api/auth/password-reset/confirm/"
CHANGE = "/api/auth/change-password/"
OLD = "OldPass-12345"
NEW = "Brand-new-Pass-98"


class PasswordTests(TestCase):
    def setUp(self):
        cache.clear()  # the rate limit counters live in the cache
        self.gym = make_gym("Gym A")
        self.user = make_user("owner@example.com", self.gym, "owner")
        self.user.set_password(OLD)
        self.user.save()
        self.client = APIClient()

    def ask_for_link(self):
        self.client.post(RESET, {"email": "owner@example.com"}, format="json")
        body = mail.outbox[-1].body
        uid = re.search(r"uid=([^&\s]+)", body).group(1)
        token = re.search(r"token=([^\s]+)", body).group(1)
        return uid, token

    def confirm(self, uid, token, password=NEW):
        return self.client.post(
            CONFIRM, {"uid": uid, "token": token, "new_password": password}, format="json"
        )

    def test_known_email_gets_a_reset_link(self):
        response = self.client.post(RESET, {"email": "Owner@Example.com"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("reset-password?uid=", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].to, ["owner@example.com"])

    def test_unknown_email_gets_the_same_answer_and_no_email(self):
        known = self.client.post(RESET, {"email": "owner@example.com"}, format="json")
        unknown = self.client.post(RESET, {"email": "nobody@example.com"}, format="json")
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(unknown.json(), known.json())
        self.assertEqual(len(mail.outbox), 1)  # only the known address got mail

    def test_inactive_user_gets_no_email(self):
        self.user.is_active = False
        self.user.save()
        self.client.post(RESET, {"email": "owner@example.com"}, format="json")
        self.assertEqual(len(mail.outbox), 0)

    def test_link_sets_a_new_password(self):
        uid, token = self.ask_for_link()
        self.assertEqual(self.confirm(uid, token).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW))

    def test_link_works_only_once(self):
        uid, token = self.ask_for_link()
        self.assertEqual(self.confirm(uid, token).status_code, 200)
        self.assertEqual(self.confirm(uid, token, "Another-Pass-77").status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW))

    def test_expired_link_fails(self):
        uid, token = self.ask_for_link()
        with override_settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.confirm(uid, token).status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_bad_token_and_bad_uid_fail(self):
        uid, token = self.ask_for_link()
        self.assertEqual(self.confirm(uid, "not-a-token").status_code, 400)
        self.assertEqual(self.confirm("zzzz", token).status_code, 400)

    def test_weak_password_is_rejected_and_link_still_works(self):
        uid, token = self.ask_for_link()
        self.assertEqual(self.confirm(uid, token, "12345").status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))
        self.assertEqual(self.confirm(uid, token).status_code, 200)

    def test_other_users_are_not_affected(self):
        gym_b = make_gym("Gym B")
        other = make_user("owner-b@example.com", gym_b, "owner")
        other.set_password(OLD)
        other.save()
        uid, token = self.ask_for_link()
        self.confirm(uid, token)
        other.refresh_from_db()
        self.assertTrue(other.check_password(OLD))

    def test_reset_requests_are_rate_limited(self):
        codes = [
            self.client.post(RESET, {"email": "nobody@example.com"}, format="json").status_code
            for _ in range(6)
        ]
        self.assertEqual(codes[:5], [200] * 5)
        self.assertEqual(codes[5], 429)

    def test_change_password_needs_the_current_one(self):
        self.client.force_login(self.user)
        wrong = self.client.post(
            CHANGE, {"current_password": "wrong", "new_password": NEW}, format="json"
        )
        self.assertEqual(wrong.status_code, 400)
        right = self.client.post(
            CHANGE, {"current_password": OLD, "new_password": NEW}, format="json"
        )
        self.assertEqual(right.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW))
        # still logged in afterwards
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)

    def test_change_password_rejects_weak_or_same_password(self):
        self.client.force_login(self.user)
        weak = self.client.post(
            CHANGE, {"current_password": OLD, "new_password": "12345"}, format="json"
        )
        same = self.client.post(
            CHANGE, {"current_password": OLD, "new_password": OLD}, format="json"
        )
        self.assertEqual(weak.status_code, 400)
        self.assertEqual(same.status_code, 400)

    def test_change_password_needs_login(self):
        response = self.client.post(
            CHANGE, {"current_password": OLD, "new_password": NEW}, format="json"
        )
        self.assertIn(response.status_code, (401, 403))