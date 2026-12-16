from types import SimpleNamespace

from django.test import TestCase

from accounts.models import User
from gyms.models import Gym, GymMembership
from gyms.tenancy import HasGymAccess

from .statistics import StatisticsView
from .views import RevenueReportView


class RevenueSwitchTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="Revenue Gym")
        self.count = 0

    def allowed(self, role, view):
        self.count += 1
        user = User.objects.create_user(
            email=f"rev{self.count}@example.com",
            password="Pass-12345-xyz",
            full_name="Revenue User",
        )
        GymMembership.objects.create(user=user, gym=self.gym, role=role)
        request = SimpleNamespace(user=user, method="GET")
        return HasGymAccess().has_permission(request, view())

    def test_views_use_the_switch(self):
        for view in (RevenueReportView, StatisticsView):
            self.assertEqual(view.read_perm, "view_revenue")
            self.assertIsNone(getattr(view, "read_roles", None))

    def test_default_owner_only(self):
        for view in (RevenueReportView, StatisticsView):
            self.assertTrue(self.allowed("owner", view))
            self.assertFalse(self.allowed("receptionist", view))
            self.assertFalse(self.allowed("trainer", view))

    def test_owner_can_grant_receptionist(self):
        self.gym.role_permissions = {"receptionist": {"view_revenue": True}}
        self.gym.save()
        self.assertTrue(self.allowed("receptionist", RevenueReportView))
        self.assertTrue(self.allowed("receptionist", StatisticsView))
        self.assertFalse(self.allowed("trainer", RevenueReportView))
