from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from members.models import Member
from members.phone import PHONE_PATTERN, clean_phone
from reports.tests import make_gym, make_user


class PhoneRuleTests(SimpleTestCase):
    def test_cleaning_gives_one_form(self):
        for typed in (
            "98765 43210",
            "+91 98765-43210",
            "919876543210",
            "09876543210",
            "(98765) 43210",
        ):
            self.assertEqual(clean_phone(typed), "9876543210", typed)

    def test_a_number_that_starts_with_91_is_not_cut(self):
        self.assertEqual(clean_phone("9198765432"), "9198765432")

    def test_valid_numbers(self):
        for good in ("9876543210", "6123456789", "7000000000", "8999999999"):
            self.assertTrue(PHONE_PATTERN.match(clean_phone(good)), good)

    def test_invalid_numbers(self):
        for bad in (
            "987650000",  # 9 digits
            "98765432100",  # 11 digits
            "5876543210",  # starts with 5
            "98765abcde",
            "",
            "+1 415 555 2671",  # not an Indian number
        ):
            self.assertFalse(PHONE_PATTERN.match(clean_phone(bad)), bad)


class PhoneApiTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner)

    def add(self, phone, name="Test Member"):
        return self.client.post(
            "/api/members/", {"full_name": name, "phone": phone}, format="json"
        )

    def test_short_and_long_numbers_are_refused(self):
        for bad in ("987650000", "98765432100", "5876543210", "98765abcde"):
            resp = self.add(bad)
            self.assertEqual(resp.status_code, 400, bad)
            self.assertIn("phone", resp.json())
        self.assertEqual(Member.objects.count(), 0)

    def test_a_typed_prefix_is_removed_before_saving(self):
        resp = self.add("+91 98765 43210")
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(Member.objects.get().phone, "9876543210")

    def test_the_same_number_in_another_format_is_a_duplicate(self):
        self.assertEqual(self.add("9876543210").status_code, 201)
        resp = self.add("+919876543210", name="Same Person")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("phone", resp.json())
        self.assertEqual(Member.objects.count(), 1)