from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from attendance.models import Attendance
from gyms.models import Gym
from memberships.models import MembershipPlan, MemberSubscription
from organizations.models import Organization

from .models import Member

User = get_user_model()


class MemberPortalSummaryTests(TestCase):
    """Test suite for GET /api/members/portal-summary/"""

    def setUp(self):
        self.client = APIClient()

        self.owner1 = User.objects.create_user(
            email="owner1@test.com",
            full_name="Owner One",
            password="testpass123",
        )
        self.owner2 = User.objects.create_user(
            email="owner2@test.com",
            full_name="Owner Two",
            password="testpass123",
        )
        self.owner3 = User.objects.create_user(
            email="owner3@test.com",
            full_name="Owner Three",
            password="testpass123",
        )

        self.org = Organization.objects.create(name="FitLife Org", owner=self.owner1)
        self.gym1 = Gym.objects.create(
            name="FitLife Downtown",
            organization=self.org,
        )

        self.org_uptown = Organization.objects.create(name="FitLife Uptown Org", owner=self.owner2)
        self.gym2 = Gym.objects.create(
            name="FitLife Uptown",
            organization=self.org_uptown,
        )

        self.org2 = Organization.objects.create(name="PowerGym Org", owner=self.owner3)
        self.gym3 = Gym.objects.create(
            name="PowerGym Central",
            organization=self.org2,
        )

        self.user1 = User.objects.create_user(
            email="user1@test.com",
            full_name="User One",
            password="testpass123",
        )
        self.user2 = User.objects.create_user(
            email="user2@test.com",
            full_name="User Two",
            password="testpass123",
        )

        self.member1_gym1 = Member.objects.create(
            gym=self.gym1,
            full_name="John Doe",
            phone="9876543210",
            email="john@test.com",
            user=self.user1,
            cp_balance=150,
            is_active=True,
        )
        self.member1_gym2 = Member.objects.create(
            gym=self.gym2,
            full_name="John Doe",
            phone="9876543210",
            email="john@test.com",
            user=self.user1,
            cp_balance=250,
            is_active=True,
        )
        self.member1_gym3 = Member.objects.create(
            gym=self.gym3,
            full_name="John Doe",
            phone="9876543210",
            email="john@test.com",
            user=self.user1,
            cp_balance=100,
            is_active=True,
        )

        self.member2_gym1 = Member.objects.create(
            gym=self.gym1,
            full_name="Jane Smith",
            phone="9876543211",
            email="jane@test.com",
            user=self.user2,
            cp_balance=500,
            is_active=True,
        )

        self.plan1 = MembershipPlan.objects.create(
            gym=self.gym1,
            name="Monthly Pro",
            duration_days=30,
            price=Decimal("1500.00"),
        )
        self.plan2 = MembershipPlan.objects.create(
            gym=self.gym3,
            name="Quarterly Gold",
            duration_days=90,
            price=Decimal("4000.00"),
        )

    def test_unauthenticated_request_rejected(self):
        res = self.client.get("/api/members/portal-summary/")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_multi_gym_and_cross_org_profiles(self):
        self.client.force_authenticate(user=self.user1)
        res = self.client.get("/api/members/portal-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["profiles"]), 3)
        self.assertEqual(res.data["total_cp_balance"], 500)

    def test_active_memberships_and_days_left(self):
        today = timezone.now().date()
        MemberSubscription.objects.create(
            gym=self.gym1,
            member=self.member1_gym1,
            plan=self.plan1,
            plan_name=self.plan1.name,
            price=self.plan1.price,
            start_date=today - timedelta(days=5),
            end_date=today + timedelta(days=25),
            is_cancelled=False,
        )
        MemberSubscription.objects.create(
            gym=self.gym3,
            member=self.member1_gym3,
            plan=self.plan2,
            plan_name=self.plan2.name,
            price=self.plan2.price,
            start_date=today - timedelta(days=100),
            end_date=today - timedelta(days=10),
            is_cancelled=False,
        )

        self.client.force_authenticate(user=self.user1)
        res = self.client.get("/api/members/portal-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["active_memberships"]), 1)
        self.assertEqual(res.data["active_memberships"][0]["plan_name"], "Monthly Pro")
        self.assertEqual(res.data["active_memberships"][0]["days_left"], 25)
        self.assertEqual(res.data["active_memberships"][0]["organization_name"], "FitLife Org")

    def test_recent_attendance_window_and_user_isolation(self):
        today = timezone.now().date()
        Attendance.objects.create(gym=self.gym1, member=self.member1_gym1, date=today)
        Attendance.objects.create(
            gym=self.gym2, member=self.member1_gym2, date=today - timedelta(days=15)
        )
        Attendance.objects.create(
            gym=self.gym1, member=self.member1_gym1, date=today - timedelta(days=45)
        )
        Attendance.objects.create(gym=self.gym1, member=self.member2_gym1, date=today)

        self.client.force_authenticate(user=self.user1)
        res = self.client.get("/api/members/portal-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["recent_attendance_count"], 2)

    def test_user_with_no_profiles_returns_empty(self):
        empty_user = User.objects.create_user(
            email="newmember@test.com",
            full_name="New Member",
            password="testpass123",
        )
        self.client.force_authenticate(user=empty_user)
        res = self.client.get("/api/members/portal-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {
            "profiles": [],
            "active_memberships": [],
            "recent_attendance_count": 0,
            "total_cp_balance": 0,
        })