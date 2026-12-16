"""Tests for M2.1.2 - Backfill data migration and registration provisioning."""

from decimal import Decimal
from importlib import import_module

from django.contrib.auth import get_user_model
from django.test import TestCase

from .models import Organization

User = get_user_model()


class GymRegistrationProvisioningTest(TestCase):
    """Tests for Organization & Location auto-provisioning during gym registration."""

    def setUp(self):
        self.api_url = "/api/auth/register-gym/"

    def test_registration_creates_user_gym_membership_org_location(self):
        """Test that registering a gym creates User, Gym, GymMembership, Organization, and Location."""
        from gyms.models import Gym, GymMembership
        from organizations.models import Location

        data = {
            "full_name": "John Doe",
            "email": "john@example.com",
            "phone": "9999988877",
            "password": "SecurePass123!",
            "gym_name": "Test Gym",
            "address": "123 Main Street",
            "city": "Mumbai",
            "state": "Maharashtra",
            "country": "IN",
            "gym_contact_phone": "9999988877",
        }

        response = self.client.post(self.api_url, data, content_type="application/json")

        self.assertEqual(response.status_code, 201)

        # Verify User was created
        user = User.objects.get(email="john@example.com")
        self.assertEqual(user.full_name, "John Doe")

        # Verify Gym was created
        gym = Gym.objects.get(name="Test Gym")
        self.assertEqual(gym.name, "Test Gym")
        self.assertEqual(gym.address, "123 Main Street")
        self.assertEqual(gym.city, "Mumbai")

        # Verify GymMembership was created
        membership = GymMembership.objects.get(user=user, gym=gym)
        self.assertEqual(membership.role, GymMembership.Role.OWNER)

        # Verify Organization was created
        org = Organization.objects.get(name="Test Gym")
        self.assertEqual(org.name, "Test Gym")
        self.assertEqual(org.org_type, Organization.OrgType.GYM)
        self.assertEqual(org.owner, user)
        self.assertEqual(org.contact_phone, "9999988877")
        self.assertTrue(org.is_active)

        # Verify Location was created
        location = Location.objects.get(organization=org, is_primary=True)
        self.assertEqual(location.name, "Main Branch")
        self.assertTrue(location.is_primary)
        self.assertEqual(location.address, "123 Main Street")
        self.assertEqual(location.city, "Mumbai")
        self.assertEqual(location.state, "Maharashtra")
        self.assertEqual(location.country, "IN")
        self.assertEqual(location.timings, gym.timings)
        self.assertTrue(location.is_active)

        # Verify gym.organization is linked
        gym.refresh_from_db()
        self.assertEqual(gym.organization, org)

    def test_registration_with_minimal_fields(self):
        """Test registration with only required fields (address fields optional)."""
        from gyms.models import Gym, GymMembership
        from organizations.models import Organization, Location

        data = {
            "full_name": "Minimal User",
            "email": "minimal@example.com",
            "phone": "8888877766",
            "password": "SecurePass123!",
            "gym_name": "Minimal Gym",
        }

        response = self.client.post(self.api_url, data, content_type="application/json")

        self.assertEqual(response.status_code, 201)

        gym = Gym.objects.get(name="Minimal Gym")
        org = Organization.objects.get(name="Minimal Gym")
        location = Location.objects.get(organization=org, is_primary=True)

        self.assertEqual(gym.organization, org)
        self.assertEqual(location.name, "Main Branch")

    def test_gym_slug_is_generated_on_organization(self):
        """Test that Organization slug is auto-generated from gym name."""
        from gyms.models import Gym

        data = {
            "full_name": "Slug User",
            "email": "slug@example.com",
            "phone": "7777766655",
            "password": "SecurePass123!",
            "gym_name": "Unique Slug Gym",
        }

        self.client.post(self.api_url, data, content_type="application/json")

        org = Organization.objects.get(name="Unique Slug Gym")
        self.assertTrue(org.slug.startswith("unique-slug-gym"))


class BackfillMigrationTest(TestCase):
    """Tests for the backfill migration functionality."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="owner@example.com",
            full_name="Owner User",
            password="testpass123"
        )

    def test_backfill_creates_organization_for_existing_gym(self):
        """Test that existing Gym without organization gets Organization and Location created."""
        from gyms.models import Gym, GymMembership
        from organizations.models import Location

        # Create a Gym directly (simulating pre-existing gym)
        gym = Gym.objects.create(
            name="Legacy Gym",
            code="legacy-1234",
            address="456 Old Street",
            city="Bangalore",
            state="Karnataka",
            country="IN",
            contact_phone="8888877766",
            timings="6AM-10PM",
        )
        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER
        )

        # Verify gym has no organization before migration
        self.assertIsNone(gym.organization)
        self.assertEqual(Organization.objects.count(), 0)

        # Import and run the backfill function directly
        mod = import_module("gyms.migrations.0013_backfill_gym_organizations")

        from django.apps import apps
        forward_backfill = mod.forward_backfill
        forward_backfill(apps, None)

        # Verify Organization was created
        org = Organization.objects.get(name="Legacy Gym")
        self.assertEqual(org.name, "Legacy Gym")
        self.assertEqual(org.owner, self.user)
        self.assertEqual(org.org_type, Organization.OrgType.GYM)

        # Verify Location was created
        location = Location.objects.get(organization=org, is_primary=True)
        self.assertEqual(location.name, "Main Branch")
        self.assertTrue(location.is_primary)

        # Verify gym is linked
        gym.refresh_from_db()
        self.assertEqual(gym.organization, org)

    def test_backfill_is_idempotent(self):
        """Test that running backfill twice doesn't duplicate organizations."""
        from gyms.models import Gym, GymMembership
        from organizations.models import Location

        # Create existing Gym
        gym = Gym.objects.create(
            name="Idempotent Gym",
            code="idem-5678",
        )
        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER
        )

        # Import and run the backfill function directly
        mod = import_module("gyms.migrations.0013_backfill_gym_organizations")

        from django.apps import apps
        forward_backfill = mod.forward_backfill
        forward_backfill(apps, None)  # Run once
        forward_backfill(apps, None)  # Run again - should be idempotent

        # Should still have only one organization
        self.assertEqual(Organization.objects.filter(name="Idempotent Gym").count(), 1)
        self.assertEqual(Location.objects.filter(organization__name="Idempotent Gym", is_primary=True).count(), 1)

    def test_gym_without_owner_is_skipped(self):
        """Test that Gyms without an owner user are safely skipped."""
        from gyms.models import Gym

        # Create a Gym without membership (orphaned)
        Gym.objects.create(
            name="Orphan Gym",
            code="orphan-9999",
        )

        # Import and run the backfill function directly
        mod = import_module("gyms.migrations.0013_backfill_gym_organizations")

        from django.apps import apps
        forward_backfill = mod.forward_backfill
        forward_backfill(apps, None)

        # No organization should be created for orphaned gym
        self.assertEqual(Organization.objects.filter(name="Orphan Gym").count(), 0)