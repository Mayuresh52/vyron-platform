"""Tests for the organizations app - Organization and Location models."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase

from .models import Organization, Location


User = get_user_model()


class OrganizationModelTest(TestCase):
    """Tests for Organization model."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="owner@example.com",
            full_name="Owner User",
            password="testpass123"
        )

    def test_organization_creation(self):
        """Test basic organization creation."""
        org = Organization.objects.create(
            name="Test Gym",
            org_type=Organization.OrgType.GYM,
            owner=self.user,
        )
        self.assertEqual(org.name, "Test Gym")
        self.assertEqual(org.org_type, Organization.OrgType.GYM)
        self.assertEqual(org.owner, self.user)
        self.assertTrue(org.is_active)
        self.assertFalse(org.is_verified)

    def test_unique_slug_auto_generation(self):
        """Test that unique slug is auto-generated on save."""
        org1 = Organization(
            name="Test Gym",
            org_type=Organization.OrgType.GYM,
            owner=self.user,
        )
        org1.save()

        # Slug should be auto-generated
        self.assertIsNotNone(org1.slug)
        self.assertTrue(org1.slug.startswith("test-gym"))

    def test_unique_slug_generation_on_collision(self):
        """Test that slug uniqueness is enforced with suffix on collision."""
        org1 = Organization(
            name="Unique Gym",
            org_type=Organization.OrgType.GYM,
            owner=self.user,
        )
        org1.save()

        # Create a second organization with same name
        user2 = User.objects.create_user(
            email="owner2@example.com",
            full_name="Owner 2",
            password="testpass123"
        )
        org2 = Organization(
            name="Unique Gym",
            org_type=Organization.OrgType.GYM,
            owner=user2,
        )
        org2.save()

        # Slugs should be different
        self.assertNotEqual(org1.slug, org2.slug)
        self.assertTrue(org2.slug.startswith("unique-gym-"))

    def test_custom_slug(self):
        """Test that custom slug can be provided."""
        org = Organization(
            name="Custom Gym",
            slug="custom-gym-slug",
            org_type=Organization.OrgType.GYM,
            owner=self.user,
        )
        org.save()

        self.assertEqual(org.slug, "custom-gym-slug")

    def test_org_type_choices(self):
        """Test all organization type choices."""
        for org_type in Organization.OrgType:
            org = Organization.objects.create(
                name=f"Test {org_type.label}",
                org_type=org_type,
                owner=self.user,
            )
            self.assertEqual(org.org_type, org_type)

    def test_description_and_contact_optional(self):
        """Test that description and contact fields are optional."""
        org = Organization(
            name="Minimal Gym",
            owner=self.user,
        )
        org.save()

        self.assertEqual(org.description, "")
        self.assertEqual(org.contact_email, "")
        self.assertEqual(org.contact_phone, "")


class LocationModelTest(TestCase):
    """Tests for Location model."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="owner@example.com",
            full_name="Owner User",
            password="testpass123"
        )
        self.org = Organization.objects.create(
            name="Test Gym Organization",
            owner=self.user,
        )

    def test_location_creation(self):
        """Test basic location creation."""
        location = Location.objects.create(
            organization=self.org,
            name="Main Branch",
        )
        self.assertEqual(location.name, "Main Branch")
        self.assertEqual(location.organization, self.org)
        self.assertFalse(location.is_primary)
        self.assertTrue(location.is_active)

    def test_primary_location_allowed(self):
        """Test that creating a primary location works."""
        location = Location.objects.create(
            organization=self.org,
            name="Main Branch",
            is_primary=True,
        )
        self.assertTrue(location.is_primary)

    def test_only_one_primary_location_per_org(self):
        """Test that only one primary location is allowed per organization."""
        # Create first primary location
        loc1 = Location.objects.create(
            organization=self.org,
            name="Main Branch",
            is_primary=True,
            address="123 Main St",
        )

        # Attempting to create a second primary location should raise IntegrityError
        with self.assertRaises(IntegrityError):
            Location.objects.create(
                organization=self.org,
                name="Secondary Branch",
                is_primary=True,
                address="456 Oak St",
            )

    def test_multiple_orgs_can_have_primary(self):
        """Test that multiple organizations can each have a primary location."""
        org2 = Organization.objects.create(
            name="Another Gym",
            owner=self.user,
        )

        loc1 = Location.objects.create(
            organization=self.org,
            name="Main Branch",
            is_primary=True,
        )
        loc2 = Location.objects.create(
            organization=org2,
            name="Main Branch",
            is_primary=True,
        )

        # Both should have primary locations
        self.assertTrue(loc1.is_primary)
        self.assertTrue(loc2.is_primary)
        self.assertEqual(Location.objects.filter(organization=self.org, is_primary=True).count(), 1)
        self.assertEqual(Location.objects.filter(organization=org2, is_primary=True).count(), 1)

    def test_location_address_fields(self):
        """Test location address fields."""
        location = Location.objects.create(
            organization=self.org,
            name="Main Branch",
            address="123 Main Street",
            city="Mumbai",
            state="Maharashtra",
            pincode="400001",
            country="IN",
            latitude=Decimal("17.659918"),
            longitude=Decimal("75.906391"),
            timings="6AM-10PM",
        )
        self.assertEqual(location.address, "123 Main Street")
        self.assertEqual(location.city, "Mumbai")
        self.assertEqual(location.state, "Maharashtra")
        self.assertEqual(location.pincode, "400001")
        self.assertEqual(location.country, "IN")
        self.assertEqual(str(location.latitude), "17.659918")
        self.assertEqual(str(location.longitude), "75.906391")
        self.assertEqual(location.timings, "6AM-10PM")

    def test_location_str_representation(self):
        """Test string representation of Location."""
        location = Location.objects.create(
            organization=self.org,
            name="Downtown Branch",
        )
        self.assertEqual(str(location), "Downtown Branch (Test Gym Organization)")


class GymOrganizationIntegrationTest(TestCase):
    """Integration tests for linking Gym to Organization."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="gymowner@example.com",
            full_name="Gym Owner",
            password="testpass123"
        )
        self.org = Organization.objects.create(
            name="Gym Org",
            owner=self.user,
        )

    def test_gym_organization_linking(self):
        """Test linking an existing Gym to an Organization."""
        from gyms.models import Gym

        # Create a Gym directly (simulating existing Gym)
        gym = Gym.objects.create(
            name="Existing Gym",
            code="existing-1234",
        )

        # Verify gym has no organization initially
        self.assertIsNone(gym.organization)

        # Link gym to organization
        gym.organization = self.org
        gym.save()

        # Refresh from DB
        gym.refresh_from_db()

        # Verify the link
        self.assertEqual(gym.organization, self.org)

        # Verify reverse relation works
        self.assertEqual(self.org.gym_profile, gym)

    def test_gym_organization_optional(self):
        """Test that Gym.organization is optional (backward compatibility)."""
        from gyms.models import Gym

        # Create a Gym without organization (old behavior)
        gym = Gym.objects.create(
            name="Old Gym",
            code="old-gym-5678",
        )

        self.assertIsNone(gym.organization)
        self.assertEqual(gym.name, "Old Gym")
        self.assertEqual(gym.code, "old-gym-5678")

    def test_gym_code_generation_works_with_organization(self):
        """Test that Gym code generation still works after adding organization field."""
        from gyms.models import Gym

        gym = Gym.objects.create(
            name="Auto Code Gym",
            organization=self.org,
        )

        # Code should be auto-generated
        self.assertIsNotNone(gym.code)
        self.assertTrue(gym.code.startswith("auto-code-"))

    def test_gym_organization_null_is_allowed(self):
        """Test that Gym can exist without an organization."""
        from gyms.models import Gym

        gym = Gym.objects.create(name="Independent Gym")
        gym.organization = None
        gym.save()

        self.assertIsNone(gym.organization)
        self.assertEqual(Gym.objects.count(), 1)