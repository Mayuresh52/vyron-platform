from django.test import TestCase
from rest_framework.test import APIClient

from reports.tests import make_gym, make_user

URL = "/api/gym/"


class GymProfileTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner)

    def test_owner_can_read_the_details(self):
        body = self.client.get(URL).json()
        self.assertEqual(body["name"], "Gym A")
        self.assertEqual(body["code"], self.gym_a.code)
        self.assertEqual(body["gst_number"], "")
        self.assertEqual(body["timings"], "")

    def test_owner_can_update_the_details(self):
        response = self.client.patch(
            URL,
            {
                "name": "  Iron   Works  ",
                "address": "12 MG Road",
                "city": "Solapur",
                "state": "Maharashtra",
                "contact_phone": "+91 98765 43210",
                "timings": "Mon-Sat 6am-10pm",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.name, "Iron Works")
        self.assertEqual(self.gym_a.address, "12 MG Road")
        self.assertEqual(self.gym_a.city, "Solapur")
        self.assertEqual(self.gym_a.contact_phone, "+91 98765 43210")
        self.assertEqual(self.gym_a.timings, "Mon-Sat 6am-10pm")

    def test_client_cannot_change_code_or_active_flag(self):
        original_code = self.gym_a.code
        response = self.client.patch(
            URL, {"name": "New", "code": "hacked", "is_active": False}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.code, original_code)
        self.assertTrue(self.gym_a.is_active)

    def test_other_gym_is_never_touched(self):
        self.client.patch(URL, {"name": "Changed A"}, format="json")
        self.gym_b.refresh_from_db()
        self.assertEqual(self.gym_b.name, "Gym B")
        self.client.force_login(make_user("owner-b@example.com", self.gym_b, "owner"))
        self.assertEqual(self.client.get(URL).json()["name"], "Gym B")

    def test_only_the_owner_can_use_it(self):
        for role in ("receptionist", "trainer"):
            self.client.force_login(make_user(f"{role}@example.com", self.gym_a, role))
            self.assertEqual(self.client.get(URL).status_code, 403, role)
            self.assertEqual(
                self.client.patch(URL, {"name": "X"}, format="json").status_code, 403, role
            )
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.name, "Gym A")
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_blank_name_is_rejected(self):
        self.assertEqual(self.client.patch(URL, {"name": "   "}, format="json").status_code, 400)
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.name, "Gym A")

    def test_gst_number_is_checked_and_uppercased(self):
        bad = self.client.patch(URL, {"gst_number": "12345"}, format="json")
        self.assertEqual(bad.status_code, 400)
        good = self.client.patch(URL, {"gst_number": "27abcde1234f1z5"}, format="json")
        self.assertEqual(good.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.gst_number, "27ABCDE1234F1Z5")
        cleared = self.client.patch(URL, {"gst_number": ""}, format="json")
        self.assertEqual(cleared.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertEqual(self.gym_a.gst_number, "")

    def test_bad_phone_is_rejected(self):
        response = self.client.patch(URL, {"contact_phone": "call me"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_session_shows_the_new_gym_name(self):
        self.client.patch(URL, {"name": "Fresh Name"}, format="json")
        self.assertEqual(self.client.get("/api/auth/me/").json()["gym"]["name"], "Fresh Name")

    def test_put_is_not_allowed(self):
        self.assertEqual(self.client.put(URL, {"name": "X"}, format="json").status_code, 405)