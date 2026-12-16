"""Tests for OrganizationMember model and backfill migration (M2.2.1)."""

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Organization, OrganizationMember, Location

User = get_user_model()


class OrganizationMemberModelTest(TestCase):
    """Tests for OrganizationMember model."""

    def setUp(self):
        self.user1 = User.objects.create_user(
            email="user1@example.com",
            full_name="User One",
            password="testpass123"
        )
        self.user2 = User.objects.create_user(
            email="user2@example.com",
            full_name="User Two",
            password="testpass123"
        )

    def test_organization_member_creation(self):
        """Test basic OrganizationMember creation."""
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user1,
        )
        location = Location.objects.create(
            organization=org,
            name="Main Branch",
            is_primary=True,
        )

        member = OrganizationMember.objects.create(
            organization=org,
            user=self.user1,
            role=OrganizationMember.Role.OWNER,
            default_location=location,
        )

        self.assertEqual(member.organization, org)
        self.assertEqual(member.user, self.user1)
        self.assertEqual(member.role, OrganizationMember.Role.OWNER)
        self.assertEqual(member.default_location, location)
        self.assertTrue(member.is_active)

    def test_user_can_belong_to_multiple_organizations(self):
        """Test that one user can be a member of multiple organizations."""
        org1 = Organization.objects.create(
            name="Org 1",
            owner=self.user1,
        )
        org2 = Organization.objects.create(
            name="Org 2",
            owner=self.user1,  # Same owner
        )
        location1 = Location.objects.create(organization=org1, name="Branch 1", is_primary=True)
        location2 = Location.objects.create(organization=org2, name="Branch 2", is_primary=True)

        # Create OrganizationMember for org1
        member1 = OrganizationMember.objects.create(
            organization=org1,
            user=self.user1,
            role=OrganizationMember.Role.OWNER,
            default_location=location1,
        )

        # Create OrganizationMember for org2 with different role
        member2 = OrganizationMember.objects.create(
            organization=org2,
            user=self.user1,
            role=OrganizationMember.Role.TRAINER,
            default_location=location2,
        )

        self.assertEqual(OrganizationMember.objects.filter(user=self.user1).count(), 2)
        self.assertEqual(member1.role, OrganizationMember.Role.OWNER)
        self.assertEqual(member2.role, OrganizationMember.Role.TRAINER)

    def test_duplicate_membership_raises_integrity_error(self):
        """Test that adding duplicate (organization, user) pair raises IntegrityError."""
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user1,
        )
        location = Location.objects.create(organization=org, name="Branch", is_primary=True)

        # Create first membership
        OrganizationMember.objects.create(
            organization=org,
            user=self.user1,
            role=OrganizationMember.Role.OWNER,
            default_location=location,
        )

        # Attempting to create duplicate should raise IntegrityError
        with self.assertRaises(IntegrityError):
            OrganizationMember.objects.create(
                organization=org,
                user=self.user1,
                role=OrganizationMember.Role.TRAINER,
            )

    def test_role_choices(self):
        """Test all role choices."""
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user1,
        )
        location = Location.objects.create(organization=org, name="Branch", is_primary=True)

        for role in OrganizationMember.Role:
            role_user = User.objects.create_user(
                email=f"{role.value}@example.com",
                full_name=f"Role User {role.label}",
                password="testpass123"
            )
            member = OrganizationMember.objects.create(
                organization=org,
                user=role_user,
                role=role,
                default_location=location,
            )
            self.assertEqual(member.role, role)

    def test_str_representation(self):
        """Test string representation of OrganizationMember."""
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user1,
        )
        location = Location.objects.create(organization=org, name="Branch", is_primary=True)

        member = OrganizationMember.objects.create(
            organization=org,
            user=self.user1,
            role=OrganizationMember.Role.OWNER,
            default_location=location,
        )

        member_str = str(member)
        self.assertIn(self.user1.email, member_str)
        self.assertIn("owner", member_str.lower())  # role value is lowercase
        self.assertIn("Test Org", member_str)


class GymRegistrationCreatesOrganizationMemberTest(TestCase):
    """Tests for OrganizationMember creation during gym registration."""

    def setUp(self):
        self.api_url = "/api/auth/register-gym/"
        self.client = APIClient()

    def test_registration_creates_organization_member(self):
        """Test that registering a gym creates OrganizationMember."""
        from gyms.models import GymMembership
        from organizations.models import OrganizationMember

        data = {
            "full_name": "Owner User",
            "email": "owner@example.com",
            "phone": "9999988877",
            "password": "SecurePass123!",
            "gym_name": "Test Gym",
            "address": "123 Main Street",
            "city": "Mumbai",
            "state": "Maharashtra",
            "country": "IN",
            "gym_contact_phone": "9999988877",
        }

        response = self.client.post(self.api_url, data, format="json")

        self.assertEqual(response.status_code, 201)

        user = User.objects.get(email="owner@example.com")

        # Verify OrganizationMember was created
        org_member = OrganizationMember.objects.get(user=user)
        self.assertEqual(org_member.role, OrganizationMember.Role.OWNER)
        self.assertTrue(org_member.is_active)

        # Verify it's linked to the correct organization
        self.assertEqual(org_member.organization.name, "Test Gym")

        # Verify default_location is the primary location
        self.assertIsNotNone(org_member.default_location)
        self.assertTrue(org_member.default_location.is_primary)


class BackfillMigrationTest(TestCase):
    """Tests for the backfill migration."""

    def setUp(self):
        self.user1 = User.objects.create_user(
            email="owner1@example.com",
            full_name="Owner One",
            password="testpass123"
        )

    def test_backfill_creates_organization_members(self):
        """Test that backfill creates OrganizationMember for existing GymMembership."""
        from importlib import import_module
        from django.apps import apps

        from gyms.models import Gym, GymMembership, GymSettings
        from organizations.models import Organization

        # Create a gym with organization
        gym = Gym.objects.create(name="Legacy Gym", code="legacy-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Legacy Gym Org",
            owner=self.user1,
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        # Create GymMembership
        GymMembership.objects.create(
            user=self.user1,
            gym=gym,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )

        # Verify no OrganizationMember exists yet
        self.assertEqual(OrganizationMember.objects.filter(organization=org, user=self.user1).count(), 0)

        # Run the backfill migration
        mod = import_module("gyms.migrations.0014_backfill_organization_members")
        forward = mod.create_organization_members
        forward(apps, None)

        # Verify OrganizationMember was created
        org_member = OrganizationMember.objects.get(organization=org, user=self.user1)
        self.assertEqual(org_member.role, OrganizationMember.Role.OWNER)
        self.assertTrue(org_member.is_active)

    def test_backfill_is_idempotent(self):
        """Test that running backfill twice doesn't duplicate records."""
        from importlib import import_module
        from django.apps import apps

        from gyms.models import Gym, GymMembership, GymSettings
        from organizations.models import Organization

        # Create gym and membership
        gym = Gym.objects.create(name="Idempotent Gym", code="idem-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Idempotent Org",
            owner=self.user1,
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        GymMembership.objects.create(
            user=self.user1,
            gym=gym,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )

        # Run backfill twice
        mod = import_module("gyms.migrations.0014_backfill_organization_members")
        forward = mod.create_organization_members
        forward(apps, None)
        forward(apps, None)

        # Should still have only one OrganizationMember
        self.assertEqual(OrganizationMember.objects.filter(organization=org, user=self.user1).count(), 1)