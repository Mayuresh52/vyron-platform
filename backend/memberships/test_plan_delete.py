from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings

from .models import MemberSubscription, MembershipPlan

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/plans/"


class PlanDeleteTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="Gym A")
        GymSettings.objects.create(gym=self.gym)
        self.owner = User.objects.create_user(
            email="owner@example.com", password=PASSWORD, full_name="Owner"
        )
        GymMembership.objects.create(user=self.owner, gym=self.gym, role="owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1500.00"
        )
        self.client = APIClient()
        self.client.force_login(self.owner)

    def test_plan_cannot_be_deleted(self):
        response = self.client.delete(f"{URL}{self.plan.id}/")
        self.assertEqual(response.status_code, 405)
        self.assertTrue(MembershipPlan.objects.filter(pk=self.plan.pk).exists())

    def test_plan_can_still_be_deactivated(self):
        response = self.client.patch(
            f"{URL}{self.plan.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.plan.refresh_from_db()
        self.assertFalse(self.plan.is_active)