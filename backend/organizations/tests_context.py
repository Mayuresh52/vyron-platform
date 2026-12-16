"""Tests for Organization context resolution and multi-org access (M2.2.2)."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Organization, OrganizationMember, Location

User = get_user_model()


class MyOrganizationsViewTest(TestCase):
    """Tests for /api/organizations/mine/ endpoint."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="multi@example.com",
            full_name="Multi Org User",
            password="testpass123"
        )
        self.client = APIClient()

    def test_returns_all_organizations_for_user(self):
        """Test that user gets all their organizations with roles."""
        # Create Org A - user is owner
        org_a = Organization.objects.create(
            name="Org A",
            owner=self.user,
        )
        loc_a = Location.objects.create(organization=org_a, name="Branch A1", is_primary=True)
        OrganizationMember.objects.create(
            organization=org_a,
            user=self.user,
            role=OrganizationMember.Role.OWNER,
            default_location=loc_a,
        )

        # Create Org B - user is admin
        org_b = Organization.objects.create(
            name="Org B",
            owner=User.objects.create_user(email="owner_b@example.com", full_name="Owner B", password="pass"),
        )
        loc_b = Location.objects.create(organization=org_b, name="Branch B1", is_primary=True)
        OrganizationMember.objects.create(
            organization=org_b,
            user=self.user,
            role=OrganizationMember.Role.ADMIN,
            default_location=loc_b,
        )

        self.client.force_login(self.user)
        response = self.client.get("/api/organizations/mine/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 2)

        # Verify both organizations are returned
        org_names = [m["organization"]["name"] for m in response.data]
        self.assertIn("Org A", org_names)
        self.assertIn("Org B", org_names)

        # Verify roles
        org_a_member = next(m for m in response.data if m["organization"]["name"] == "Org A")
        org_b_member = next(m for m in response.data if m["organization"]["name"] == "Org B")
        self.assertEqual(org_a_member["role"], "owner")
        self.assertEqual(org_b_member["role"], "admin")


class OrganizationContextSwitcherTest(TestCase):
    """Tests for X-Organization-ID header context switching."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="switch@example.com",
            full_name="Switch User",
            password="testpass123"
        )
        self.client = APIClient()

    def _setup_orgs(self):
        """Create two organizations for the user."""
        # Org A - user is owner
        self.org_a = Organization.objects.create(name="Org A", owner=self.user)
        self.loc_a = Location.objects.create(organization=self.org_a, name="A Branch", is_primary=True)
        OrganizationMember.objects.create(
            organization=self.org_a,
            user=self.user,
            role=OrganizationMember.Role.OWNER,
            default_location=self.loc_a,
        )

        # Org B - user is trainer
        self.org_b = Organization.objects.create(
            name="Org B",
            owner=User.objects.create_user(email="owner_b@example.com", full_name="Owner B", password="pass"),
        )
        self.loc_b = Location.objects.create(organization=self.org_b, name="B Branch", is_primary=True)
        OrganizationMember.objects.create(
            organization=self.org_b,
            user=self.user,
            role=OrganizationMember.Role.TRAINER,
            default_location=self.loc_b,
        )

    def test_switch_to_org_a(self):
        """Test switching to Org A via X-Organization-ID."""
        self._setup_orgs()
        self.client.force_login(self.user)

        # Switch to Org A
        response = self.client.get(
            "/api/organizations/current/",
            HTTP_X_ORGANIZATION_ID=self.org_a.id
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "Org A")

    def test_switch_to_org_b(self):
        """Test switching to Org B via X-Organization-ID."""
        self._setup_orgs()
        self.client.force_login(self.user)

        # Switch to Org B
        response = self.client.get(
            "/api/organizations/current/",
            HTTP_X_ORGANIZATION_ID=self.org_b.id
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "Org B")

    def test_switch_to_unauthorized_org_returns_403(self):
        """Test that switching to org user is not member of returns 403."""
        self._setup_orgs()

        # Create Org C - user is NOT a member
        org_c = Organization.objects.create(
            name="Org C",
            owner=User.objects.create_user(email="owner_c@example.com", full_name="Owner C", password="pass"),
        )

        self.client.force_login(self.user)

        response = self.client.get(
            "/api/organizations/current/",
            HTTP_X_ORGANIZATION_ID=org_c.id
        )

        self.assertEqual(response.status_code, 403)

    def test_omit_header_preserves_backward_compat(self):
        """Test that omitting X-Organization-ID still works (backward compat)."""
        from gyms.models import Gym, GymMembership, GymSettings

        self._setup_orgs()

        # Create a gym linked to Org A (for backward compat Gym OS)
        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)
        gym.organization = self.org_a
        gym.save(update_fields=["organization"])
        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER,
        )

        self.client.force_login(self.user)

        # Without header - should fall back to gym.organization
        response = self.client.get("/api/organizations/current/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "Org A")

    def test_locations_switch_with_org_header(self):
        """Test that /locations/ also switches with X-Organization-ID."""
        self._setup_orgs()
        self.client.force_login(self.user)

        # Add a second location to Org A
        loc_a2 = Location.objects.create(organization=self.org_a, name="A Branch 2", address="123 St")

        # Get locations for Org A
        response_a = self.client.get(
            "/api/organizations/locations/",
            HTTP_X_ORGANIZATION_ID=self.org_a.id
        )
        self.assertEqual(response_a.status_code, 200)
        self.assertEqual(len(response_a.data), 2)

        # Get locations for Org B
        response_b = self.client.get(
            "/api/organizations/locations/",
            HTTP_X_ORGANIZATION_ID=self.org_b.id
        )
        self.assertEqual(response_b.status_code, 200)
        self.assertEqual(len(response_b.data), 1)
        self.assertEqual(response_b.data[0]["name"], "B Branch")


class InvalidHeaderHandlingTest(TestCase):
    """Tests for invalid X-Organization-ID handling."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="header@example.com",
            full_name="Header User",
            password="testpass123"
        )
        self.client = APIClient()

    def test_non_numeric_header_returns_403(self):
        """Test that non-numeric X-Organization-ID returns 403."""
        org = Organization.objects.create(name="Test Org", owner=self.user)
        Location.objects.create(organization=org, name="Branch", is_primary=True)
        OrganizationMember.objects.create(
            organization=org, user=self.user, role=OrganizationMember.Role.OWNER,
            default_location=org.locations.first(),
        )

        self.client.force_login(self.user)
        response = self.client.get(
            "/api/organizations/current/",
            HTTP_X_ORGANIZATION_ID="not-a-number"
        )

        self.assertEqual(response.status_code, 403)