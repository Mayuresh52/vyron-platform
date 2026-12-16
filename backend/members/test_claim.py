from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import Gym
from organizations.models import Organization

from .models import Member, generate_public_token

User = get_user_model()


class MemberClaimViewTests(TestCase):
    """Test suite for POST /api/members/claim/"""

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

        self.org1 = Organization.objects.create(name="Iron Hub Org", owner=self.owner1)
        self.gym1 = Gym.objects.create(name="Iron Hub Main", organization=self.org1)

        self.org2 = Organization.objects.create(name="Apex Combat Org", owner=self.owner2)
        self.gym2 = Gym.objects.create(name="Apex Combat Club", organization=self.org2)

        self.user1 = User.objects.create_user(
            email="athlete@test.com",
            full_name="Rohan Patil",
            password="testpass123",
        )
        self.user2 = User.objects.create_user(
            email="other@test.com",
            full_name="Other Member",
            password="testpass123",
        )

        self.unclaimed_gym1 = Member.objects.create(
            gym=self.gym1,
            full_name="Rohan Patil",
            phone="9876543210",
            email="athlete@test.com",
            public_token=generate_public_token(),
            cp_balance=120,
            is_active=True,
        )
        self.unclaimed_gym2 = Member.objects.create(
            gym=self.gym2,
            full_name="Rohan Patil",
            phone="9876543210",
            email="ATHLETE@TEST.COM",
            public_token=generate_public_token(),
            cp_balance=80,
            is_active=True,
        )
        self.claimed_by_user2 = Member.objects.create(
            gym=self.gym1,
            full_name="Other Member",
            phone="9123456789",
            email="other@test.com",
            user=self.user2,
            public_token=generate_public_token(),
            cp_balance=300,
            is_active=True,
        )

    def test_unauthenticated_rejected(self):
        res = self.client.post("/api/members/claim/", {"mode": "auto"}, format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_claim_by_valid_pass_token(self):
        self.client.force_authenticate(user=self.user1)

        res = self.client.post(
            "/api/members/claim/",
            {"token": self.unclaimed_gym1.public_token},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["id"], self.unclaimed_gym1.id)
        self.assertEqual(res.data["gym_name"], "Iron Hub Main")
        self.assertEqual(res.data["organization_name"], "Iron Hub Org")
        self.assertEqual(res.data["cp_balance"], 120)

        self.unclaimed_gym1.refresh_from_db()
        self.assertEqual(self.unclaimed_gym1.user_id, self.user1.id)

    def test_claim_by_pass_token_is_idempotent_for_same_user(self):
        self.unclaimed_gym1.user = self.user1
        self.unclaimed_gym1.save(update_fields=["user"])

        self.client.force_authenticate(user=self.user1)

        res = self.client.post(
            "/api/members/claim/",
            {"token": self.unclaimed_gym1.public_token},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["id"], self.unclaimed_gym1.id)

    def test_claim_by_pass_token_rejected_when_owned_by_another_user(self):
        self.client.force_authenticate(user=self.user1)

        res = self.client.post(
            "/api/members/claim/",
            {"token": self.claimed_by_user2.public_token},
            format="json",
        )
        self.assertIn(res.status_code, (status.HTTP_400_BAD_REQUEST, status.HTTP_409_CONFLICT))

        self.claimed_by_user2.refresh_from_db()
        self.assertEqual(self.claimed_by_user2.user_id, self.user2.id)

    def test_claim_by_invalid_token_returns_400(self):
        self.client.force_authenticate(user=self.user1)
        res = self.client.post(
            "/api/members/claim/", {"token": "invalid-tampered-token"}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_auto_claim_by_email_links_multiple_gyms(self):
        self.client.force_authenticate(user=self.user1)
        res = self.client.post("/api/members/claim/", {"mode": "auto"}, format="json")

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["claimed_count"], 2)
        claimed_ids = {item["id"] for item in res.data["claimed"]}
        self.assertEqual(claimed_ids, {self.unclaimed_gym1.id, self.unclaimed_gym2.id})

        self.unclaimed_gym1.refresh_from_db()
        self.unclaimed_gym2.refresh_from_db()
        self.assertEqual(self.unclaimed_gym1.user_id, self.user1.id)
        self.assertEqual(self.unclaimed_gym2.user_id, self.user1.id)

    def test_auto_claim_by_normalized_phone(self):
        phone_only_user = User.objects.create_user(
            email="different-email@test.com",
            full_name="Rohan Phone",
            password="testpass123",
        )
        self.client.force_authenticate(user=phone_only_user)

        res = self.client.post(
            "/api/members/claim/", {"mode": "auto", "phone": "+91 98765-43210"}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["claimed_count"], 2)

    def test_auto_claim_no_matches_returns_404(self):
        stranger = User.objects.create_user(
            email="nobody@test.com",
            full_name="No Match",
            password="testpass123",
        )
        self.client.force_authenticate(user=stranger)

        res = self.client.post("/api/members/claim/", {"mode": "auto"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)