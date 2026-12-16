from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership

from .models import MembershipPlan

PASSWORD = "Str0ng!Pass#2026"
LIST_URL = "/api/plans/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


class TenantIsolationTests(TestCase):
    def setUp(self):
        self.gym_a = Gym.objects.create(name="Gym A")
        self.gym_b = Gym.objects.create(name="Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="Secret B Plan", duration_days=30, price="999.00"
        )
        self.client = APIClient()

    def login(self, user):
        self.client.force_login(user)

    def test_list_shows_only_own_gym(self):
        self.login(self.owner_a)
        names = [p["name"] for p in self.client.get(LIST_URL).json()]
        self.assertEqual(names, ["Monthly"])

    def test_other_gyms_plan_detail_is_404(self):
        self.login(self.owner_a)
        response = self.client.get(f"{LIST_URL}{self.plan_b.id}/")
        self.assertEqual(response.status_code, 404)

    def test_cannot_edit_other_gyms_plan(self):
        self.login(self.owner_a)
        response = self.client.patch(
            f"{LIST_URL}{self.plan_b.id}/", {"price": "1.00"}, format="json"
        )
        self.assertEqual(response.status_code, 404)
        self.plan_b.refresh_from_db()
        self.assertEqual(str(self.plan_b.price), "999.00")

    def test_cannot_delete_other_gyms_plan(self):
        self.login(self.owner_a)
        response = self.client.delete(f"{LIST_URL}{self.plan_b.id}/")
        self.assertEqual(response.status_code, 405)
        self.assertTrue(MembershipPlan.objects.filter(pk=self.plan_b.pk).exists())

    def test_client_cannot_choose_the_gym_on_create(self):
        self.login(self.owner_a)
        response = self.client.post(
            LIST_URL,
            {
                "name": "Yearly",
                "duration_days": 365,
                "price": "12000.00",
                "gym": self.gym_b.id,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(MembershipPlan.objects.get(name="Yearly").gym, self.gym_a)

    def test_anonymous_user_is_rejected(self):
        self.assertIn(self.client.get(LIST_URL).status_code, (401, 403))

    def test_receptionist_can_read_and_write_plans(self):
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.login(receptionist)
        self.assertEqual(self.client.get(LIST_URL).status_code, 200)
        response = self.client.post(
            LIST_URL, {"name": "X", "duration_days": 10, "price": "1"}, format="json"
        )
        self.assertEqual(response.status_code, 201)  # receptionists may add plans now

    def test_trainer_has_no_access_to_plans(self):
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.login(trainer)
        self.assertEqual(self.client.get(LIST_URL).status_code, 403)

    def test_deactivated_membership_loses_access(self):
        GymMembership.objects.filter(user=self.owner_a).update(is_active=False)
        self.login(self.owner_a)
        self.assertEqual(self.client.get(LIST_URL).status_code, 403)

    def test_suspended_gym_loses_access(self):
        self.gym_a.is_active = False
        self.gym_a.save()
        self.login(self.owner_a)
        self.assertEqual(self.client.get(LIST_URL).status_code, 403)

    def test_plan_names_unique_per_gym_not_globally(self):
        self.login(self.owner_a)
        duplicate = {"name": "monthly", "duration_days": 30, "price": "1500.00"}
        response = self.client.post(LIST_URL, duplicate, format="json")
        self.assertEqual(response.status_code, 400)

        # Gym B may use the same name as Gym A's plan
        self.login(self.owner_b)
        same_name = {"name": "Monthly", "duration_days": 30, "price": "1000.00"}
        response = self.client.post(LIST_URL, same_name, format="json")
        self.assertEqual(response.status_code, 201)