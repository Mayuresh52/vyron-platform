"""Tests for M2.2.3 - Member User Link & Self-Service Claim."""

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from gyms.models import Gym, GymMembership, GymSettings
from members.models import Member
from organizations.models import Organization, OrganizationMember, Location

User = get_user_model()


class MemberUserLinkModelTest(TestCase):
    """Tests for Member.user ForeignKey and constraints."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="user@example.com",
            full_name="Test User",
            password="testpass123"
        )
        self.other_user = User.objects.create_user(
            email="other@example.com",
            full_name="Other User",
            password="testpass123"
        )

    def test_member_without_user_works(self):
        """Walk-in members with user=None continue working."""
        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)

        member = Member.objects.create(
            gym=gym,
            full_name="Walk-in Member",
            phone="9999988877",
        )

        self.assertIsNone(member.user)
        self.assertTrue(member.is_active)

    def test_member_with_user_link(self):
        """Member can be linked to a user."""
        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        member = Member.objects.create(
            gym=gym,
            full_name="Linked Member",
            phone="9999988877",
            user=self.user,
        )

        self.assertEqual(member.user, self.user)
        self.assertIn(member, self.user.member_profiles.all())

    def test_unique_linked_user_per_gym(self):
        """User can only link to one ACTIVE member per gym."""
        from django.db import transaction
        gym = Gym.objects.create(name="Test Gym", code="test-1234")

        Member.objects.create(
            gym=gym,
            full_name="Member 1",
            phone="9999988877",
            user=self.user,
        )

        # Attempting to link another ACTIVE member to same user in same gym should fail
        with transaction.atomic():
            with self.assertRaises(IntegrityError):
                Member.objects.create(
                    gym=gym,
                    full_name="Member 2",
                    phone="9999988878",
                    user=self.user,
                )

        # But INACTIVE member with same user should be allowed
        inactive_member = Member.objects.create(
            gym=gym,
            full_name="Member 3 Inactive",
            phone="9999988879",
            user=self.user,
            is_active=False,
        )
        self.assertEqual(inactive_member.is_active, False)

    def test_same_user_different_gyms_allowed(self):
        """User can link to members in different gyms."""
        gym1 = Gym.objects.create(name="Gym 1", code="gym-1")
        gym2 = Gym.objects.create(name="Gym 2", code="gym-2")

        member1 = Member.objects.create(
            gym=gym1,
            full_name="Member 1",
            phone="9999988877",
            user=self.user,
        )
        member2 = Member.objects.create(
            gym=gym2,
            full_name="Member 2",
            phone="9999988878",
            user=self.user,
        )

        self.assertEqual(self.user.member_profiles.count(), 2)


class MemberClaimAPITest(TestCase):
    """Tests for POST /api/members/claim/ endpoint."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="claimer@example.com",
            full_name="Claimer User",
            password="testpass123"
        )
        self.other_user = User.objects.create_user(
            email="other@example.com",
            full_name="Other User",
            password="testpass123"
        )

    def test_claim_success(self):
        """Authenticated user claims their member profile via public_token."""
        gym = Gym.objects.create(name="Test Gym", code="claim-1234")
        member = Member.objects.create(
            gym=gym,
            full_name="Claimable Member",
            phone="9999988877", public_token=f"claim-tok-{gym.code}",
        )

        self.client.force_login(self.user)
        response = self.client.post(
            "/api/members/claim/",
            {"public_token": member.public_token},
            format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["member_id"], member.id)

        member.refresh_from_db()
        self.assertEqual(member.user, self.user)

    def test_claim_invalid_token(self):
        """Invalid public_token returns 404/400."""
        self.client.force_login(self.user)
        response = self.client.post(
            "/api/members/claim/",
            {"public_token": "invalid-token-12345"},
            format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_claim_already_linked_to_other_user(self):
        """Member already linked to another user returns 400/409."""
        gym = Gym.objects.create(name="Test Gym", code="claim-456")
        member = Member.objects.create(
            gym=gym,
            full_name="Already Linked",
            phone="9999988877",
            user=self.other_user,
        )

        self.client.force_login(self.user)
        response = self.client.post(
            "/api/members/claim/",
            {"public_token": member.public_token},
            format="json"
        )

        self.assertIn(response.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_409_CONFLICT])

    def test_claim_user_already_linked_in_same_gym(self):
        """User already has another member linked in same gym."""
        gym = Gym.objects.create(name="Test Gym", code="claim-789")

        # Create first member linked to user
        Member.objects.create(
            gym=gym,
            full_name="Existing Member",
            phone="9999988877",
            user=self.user,
        )

        # Create second member (unlinked)
        new_member = Member.objects.create(
            gym=gym,
            full_name="New Member",
            phone="9999988878",
        )

        self.client.force_login(self.user)
        response = self.client.post(
            "/api/members/claim/",
            {"public_token": new_member.public_token},
            format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_claim_preserves_higher_role(self):
        """Claiming member when user is already owner/trainer preserves higher role."""
        from organizations.models import OrganizationMember
        from organizations.models import Organization

        gym = Gym.objects.create(name="Test Gym", code="claim-999")
        org = Organization.objects.create(name="Test Org", owner=self.user)
        gym.organization = org
        gym.save(update_fields=["organization"])

        # User is already owner in org
        OrganizationMember.objects.create(
            organization=org,
            user=self.user,
            role=OrganizationMember.Role.OWNER,
            is_active=True,
        )

        member = Member.objects.create(
            gym=gym,
            full_name="Claimable Member",
            phone="9999988877", public_token=f"claim-tok-{gym.code}",
        )

        self.client.force_login(self.user)
        response = self.client.post(
            "/api/members/claim/",
            {"public_token": member.public_token},
            format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Verify OrganizationMember role is still OWNER, not downgraded to "member"
        org_member = OrganizationMember.objects.get(organization=org, user=self.user)
        self.assertEqual(org_member.role, OrganizationMember.Role.OWNER)


class MyProfilesAPITest(TestCase):
    """Tests for GET /api/members/my-profiles/ endpoint."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="profiles@example.com",
            full_name="Profiles User",
            password="testpass123"
        )

    def test_my_profiles_returns_linked_members(self):
        """GET /api/members/my-profiles/ returns all linked active members."""
        gym1 = Gym.objects.create(name="Gym 1", code="gym-1")
        gym2 = Gym.objects.create(name="Gym 2", code="gym-2")

        member1 = Member.objects.create(
            gym=gym1,
            full_name="Member 1",
            phone="9999988877",
            user=self.user,
        )
        member2 = Member.objects.create(
            gym=gym2,
            full_name="Member 2",
            phone="9999988878",
            user=self.user,
        )

        # Create inactive member in gym2 (should not appear, and shouldn't conflict with gym1 constraint)
        Member.objects.create(
            gym=gym2,
            full_name="Inactive Member",
            phone="9999988879",
            user=self.user,
            is_active=False,
        )

        self.client.force_login(self.user)
        response = self.client.get("/api/members/my-profiles/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 2)

        # Verify fields
        for profile in response.data:
            self.assertIn("id", profile)
            self.assertIn("full_name", profile)
            self.assertIn("full_name", profile)
            self.assertIn("gym_name", profile)
            self.assertIn("organization_id", profile)
            self.assertIn("organization_name", profile)
            self.assertIn("cp_balance", profile)
            self.assertIn("qr_token", profile)
            self.assertIn("public_token", profile)
            self.assertIn("is_active", profile)
            self.assertIn("active_subscription", profile)

    def test_my_profiles_excludes_other_users_members(self):
        """Only returns members linked to authenticated user."""
        gym = Gym.objects.create(name="Test Gym", code="test-123")

        Member.objects.create(
            gym=gym,
            full_name="Other's Member",
            phone="9999988877",
            user=User.objects.create_user(email="other@example.com", full_name="Other", password="pass"),
        )

        self.client.force_login(self.user)
        response = self.client.get("/api/members/my-profiles/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 0)


class WalkInMemberTest(TestCase):
    """Test that walk-in members (user=None) continue working normally."""

    def test_create_walk_in_member(self):
        """Creating member without user works."""
        gym = Gym.objects.create(name="Walk-in Gym", code="walk-1234")

        member = Member.objects.create(
            gym=gym,
            full_name="Walk-in Walker",
            phone="9999988877",
        )

        self.assertIsNone(member.user)
        self.assertEqual(member.gym, gym)
        self.assertTrue(member.is_active)

    def test_walk_in_member_checkin_works(self):
        """Walk-in member can still check in (QR/RFID)."""
        from attendance.models import Attendance
        from gyms.models import GymSettings
        from gyms.timeutils import gym_today

        gym = Gym.objects.create(name="Check-in Gym", code="check-123")
        GymSettings.objects.create(gym=gym)

        member = Member.objects.create(
            gym=gym,
            full_name="Check-in Walker",
            phone="9999988877",
        )

        attendance = Attendance.objects.create(
            gym=gym,
            member=member,
            date=gym_today(gym),
        )

        self.assertEqual(attendance.member, member)
        self.assertIsNone(member.user)

