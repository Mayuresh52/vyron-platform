from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import Gym, GymMembership
from organizations.models import Organization, OrganizationProfile
from sports.models import Sport

from .models import SessionSlot

User = get_user_model()


class SchedulingTests(TestCase):
    """Tests for owner slot management and public facility schedule endpoints."""

    def setUp(self):
        self.client = APIClient()

        self.owner1 = User.objects.create_user(
            email="owner1@vyron.test",
            full_name="Owner One",
            password="testpass123",
        )
        self.owner2 = User.objects.create_user(
            email="owner2@vyron.test",
            full_name="Owner Two",
            password="testpass123",
        )

        self.org1 = Organization.objects.create(name="Iron Hub", owner=self.owner1)
        OrganizationProfile.objects.update_or_create(
            organization=self.org1,
            defaults={"is_public": True},
        )
        self.gym1 = Gym.objects.create(name="Iron Hub Main", organization=self.org1)
        GymMembership.objects.create(
            user=self.owner1,
            gym=self.gym1,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )

        self.org2 = Organization.objects.create(name="Private Arena", owner=self.owner2)
        OrganizationProfile.objects.update_or_create(
            organization=self.org2,
            defaults={"is_public": False},
        )
        self.gym2 = Gym.objects.create(name="Private Arena Main", organization=self.org2)
        GymMembership.objects.create(
            user=self.owner2,
            gym=self.gym2,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )

        self.sport, _ = Sport.objects.get_or_create(
            slug="crossfit",
            defaults={"name": "CrossFit", "category": "FITNESS"},
        )

        self.now = timezone.now()
        self.headers_gym1 = {"HTTP_X_GYM_ID": str(self.gym1.id)}
        self.headers_gym2 = {"HTTP_X_GYM_ID": str(self.gym2.id)}

    def test_owner_crud_and_cross_tenant_isolation(self):
        self.client.force_authenticate(user=self.owner1)
        start = self.now + timedelta(hours=3)
        end = start + timedelta(hours=1)

        create_res = self.client.post(
            "/api/scheduling/slots/",
            {
                "title": "Morning CrossFit WOD",
                "slot_type": "CLASS",
                "sport": self.sport.id,
                "coach_name": "Coach Vikram",
                "start_time": start.isoformat(),
                "end_time": end.isoformat(),
                "capacity": 15,
                "price": "250.00",
            },
            format="json",
            **self.headers_gym1,
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        slot_id = create_res.data["id"]
        self.assertEqual(create_res.data["spots_left"], 15)

        # Gym 2 owner cannot see or modify Gym 1's slot
        self.client.force_authenticate(user=self.owner2)
        list_gym2 = self.client.get("/api/scheduling/slots/", **self.headers_gym2)
        self.assertEqual(list_gym2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_gym2.data), 0)

        patch_gym2 = self.client.patch(
            f"/api/scheduling/slots/{slot_id}/",
            {"title": "Hacked Slot"},
            format="json",
            **self.headers_gym2,
        )
        self.assertEqual(patch_gym2.status_code, status.HTTP_404_NOT_FOUND)

        # Gym 1 owner can update and delete
        self.client.force_authenticate(user=self.owner1)
        patch_res = self.client.patch(
            f"/api/scheduling/slots/{slot_id}/",
            {"capacity": 20},
            format="json",
            **self.headers_gym1,
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["spots_left"], 20)

        del_res = self.client.delete(
            f"/api/scheduling/slots/{slot_id}/",
            **self.headers_gym1,
        )
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_validation_rejects_invalid_times_and_capacity(self):
        self.client.force_authenticate(user=self.owner1)
        start = self.now + timedelta(hours=2)

        res = self.client.post(
            "/api/scheduling/slots/",
            {
                "title": "Bad Time Slot",
                "start_time": start.isoformat(),
                "end_time": (start - timedelta(minutes=30)).isoformat(),
                "capacity": 0,
            },
            format="json",
            **self.headers_gym1,
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_schedule_returns_upcoming_active_slots_only(self):
        upcoming = SessionSlot.objects.create(
            gym=self.gym1,
            sport=self.sport,
            title="Evening HIIT",
            slot_type="BATCH",
            coach_name="Coach Sneha",
            start_time=self.now + timedelta(hours=4),
            end_time=self.now + timedelta(hours=5),
            capacity=12,
            booked_count=4,
            price=Decimal("0.00"),
            is_active=True,
        )
        SessionSlot.objects.create(
            gym=self.gym1,
            title="Yesterday Session",
            start_time=self.now - timedelta(hours=5),
            end_time=self.now - timedelta(hours=4),
            capacity=10,
            is_active=True,
        )
        SessionSlot.objects.create(
            gym=self.gym1,
            title="Cancelled Session",
            start_time=self.now + timedelta(hours=6),
            end_time=self.now + timedelta(hours=7),
            capacity=10,
            is_active=False,
        )

        res = self.client.get(f"/api/discover/{self.org1.slug}/schedule/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["id"], upcoming.id)
        self.assertEqual(res.data[0]["spots_left"], 8)

    def test_public_schedule_returns_404_for_private_or_unknown_org(self):
        res_private = self.client.get(f"/api/discover/{self.org2.slug}/schedule/")
        self.assertEqual(res_private.status_code, status.HTTP_404_NOT_FOUND)

        res_missing = self.client.get("/api/discover/non-existent-gym-slug/schedule/")
        self.assertEqual(res_missing.status_code, status.HTTP_404_NOT_FOUND)