from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership

from .models import Member

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/members/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def names(response):
    return [m["full_name"] for m in response.json()["results"]]


class MemberApiTests(TestCase):
    def setUp(self):
        self.gym_a = Gym.objects.create(name="Gym A")
        self.gym_b = Gym.objects.create(name="Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.rahul = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.amit = Member.objects.create(
            gym=self.gym_a, full_name="Amit Sharma", phone="9876543211"
        )
        self.secret = Member.objects.create(
            gym=self.gym_b, full_name="Secret Bmember", phone="9000000001"
        )
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def test_list_shows_only_own_gym(self):
        self.assertEqual(names(self.client.get(URL)), ["Amit Sharma", "Rahul Patil"])

    def test_other_gyms_member_detail_is_404(self):
        response = self.client.get(f"{URL}{self.secret.id}/")
        self.assertEqual(response.status_code, 404)

    def test_cannot_edit_other_gyms_member(self):
        response = self.client.patch(
            f"{URL}{self.secret.id}/", {"full_name": "Hacked"}, format="json"
        )
        self.assertEqual(response.status_code, 404)
        self.secret.refresh_from_db()
        self.assertEqual(self.secret.full_name, "Secret Bmember")

    def test_members_cannot_be_deleted(self):
        response = self.client.delete(f"{URL}{self.rahul.id}/")
        self.assertEqual(response.status_code, 405)
        self.assertTrue(Member.objects.filter(pk=self.rahul.pk).exists())

    def test_client_cannot_choose_gym_on_create(self):
        response = self.client.post(
            URL,
            {"full_name": "New Person", "phone": "9123456780", "gym": self.gym_b.id},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        member = Member.objects.get(phone="9123456780")
        self.assertEqual(member.gym, self.gym_a)
        self.assertEqual(member.created_by, self.owner_a)

    def test_search_never_leaks_other_gyms(self):
        response = self.client.get(URL, {"search": "Secret"})
        self.assertEqual(names(response), [])

    def test_search_by_name_and_phone(self):
        self.assertEqual(names(self.client.get(URL, {"search": "rahul"})), ["Rahul Patil"])
        self.assertEqual(names(self.client.get(URL, {"search": "3211"})), ["Amit Sharma"])

    def test_duplicate_phone_rejected_within_gym_but_allowed_across_gyms(self):
        duplicate = self.client.post(
            URL, {"full_name": "Dup", "phone": "9876543210"}, format="json"
        )
        self.assertEqual(duplicate.status_code, 400)

        self.client.force_login(self.owner_b)
        other_gym = self.client.post(
            URL, {"full_name": "Same Number", "phone": "9876543210"}, format="json"
        )
        self.assertEqual(other_gym.status_code, 201)

    def test_phone_is_cleaned(self):
        response = self.client.post(
            URL, {"full_name": "Spaced", "phone": "98765 43299"}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["phone"], "9876543299")

    def test_invalid_phone_rejected(self):
        response = self.client.post(
            URL, {"full_name": "Bad", "phone": "abc123"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_cannot_change_phone_to_an_existing_one(self):
        clash = self.client.patch(
            f"{URL}{self.amit.id}/", {"phone": "9876543210"}, format="json"
        )
        self.assertEqual(clash.status_code, 400)
        same = self.client.patch(
            f"{URL}{self.amit.id}/", {"phone": "9876543211"}, format="json"
        )
        self.assertEqual(same.status_code, 200)

    def test_deactivate_and_filter(self):
        response = self.client.patch(
            f"{URL}{self.rahul.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(names(self.client.get(URL, {"is_active": "true"})), ["Amit Sharma"])
        self.assertEqual(names(self.client.get(URL, {"is_active": "false"})), ["Rahul Patil"])
        self.assertEqual(len(names(self.client.get(URL))), 2)

    def test_roles(self):
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.client.get(URL).status_code, 200)
        created = self.client.post(
            URL, {"full_name": "By Rec", "phone": "9111111111"}, format="json"
        )
        self.assertEqual(created.status_code, 201)

        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        # Trainers can read members (only assigned ones), but never write.
        self.assertEqual(self.client.get(URL).status_code, 200)
        self.assertEqual(
            self.client.post(
                URL, {"full_name": "By Trainer", "phone": "9222222222"}, format="json"
            ).status_code,
            403,
        )

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))