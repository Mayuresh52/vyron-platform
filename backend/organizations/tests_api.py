"""Tests for Organization & Location CRUD APIs (M2.1.3)."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from .models import Location, Organization

User = get_user_model()


class OrganizationViewTest(TestCase):
    """Tests for /api/organizations/current/ endpoint."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="owner@example.com",
            full_name="Owner User",
            password="testpass123"
        )
        self.client = APIClient()

    def test_owner_can_retrieve_organization(self):
        """Test that owner can GET their organization details."""
        from gyms.models import Gym, GymMembership, GymSettings

        # Create a gym with organization
        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user,
            org_type=Organization.OrgType.GYM,
        )
        location = Location.objects.create(
            organization=org,
            name="Main Branch",
            is_primary=True,
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER
        )

        # Owner should be able to retrieve organization
        self.client.force_login(self.user)
        response = self.client.get("/api/organizations/current/")

        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.content}"
        assert response.data["name"] == "Test Org"
        assert response.data["org_type"] == "gym"

    def test_owner_can_update_organization(self):
        """Test that owner can PATCH their organization details."""
        from gyms.models import Gym, GymMembership, GymSettings

        # Create a gym with organization
        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user,
            org_type=Organization.OrgType.GYM,
            description="Original description",
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER
        )

        # Owner should be able to update organization
        self.client.force_login(self.user)
        response = self.client.patch(
            "/api/organizations/current/",
            {"description": "Updated description"},
            format="json"
        )

        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.content}"
        org.refresh_from_db()
        assert org.description == "Updated description"

    def test_non_owner_cannot_update_organization(self):
        """Test that non-owner gets 403 on PATCH."""
        from gyms.models import Gym, GymMembership, GymSettings

        # Create another user who is receptionist
        receptionist = User.objects.create_user(
            email="receptionist@example.com",
            full_name="Receptionist User",
            password="testpass123"
        )

        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Test Org",
            owner=self.user,
            org_type=Organization.OrgType.GYM,
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        GymMembership.objects.create(
            user=self.user,
            gym=gym,
            role=GymMembership.Role.OWNER
        )
        GymMembership.objects.create(
            user=receptionist,
            gym=gym,
            role=GymMembership.Role.RECEPTIONIST
        )

        # Receptionist should not be able to update
        self.client.force_login(receptionist)
        response = self.client.patch(
            "/api/organizations/current/",
            {"description": "Should fail"},
            format="json"
        )

        assert response.status_code == 403, f"Expected 403, got {response.status_code}"

    def test_user_without_gym_organization_gets_403(self):
        """Test that user without gym organization gets forbidden."""
        # Create user without gym membership
        user_no_gym = User.objects.create_user(
            email="nogym@example.com",
            full_name="No Gym User",
            password="testpass123"
        )

        self.client.force_login(user_no_gym)
        response = self.client.get("/api/organizations/current/")

        assert response.status_code == 403, f"Expected 403, got {response.status_code}"


class LocationViewSetTest(TestCase):
    """Tests for /api/organizations/locations/ endpoint."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@loc-test.com",
            full_name="Owner User",
            password="testpass123"
        )
        self.receptionist = User.objects.create_user(
            email="receptionist@loc-test.com",
            full_name="Receptionist User",
            password="testpass123"
        )
        self.trainer = User.objects.create_user(
            email="trainer@loc-test.com",
            full_name="Trainer User",
            password="testpass123"
        )
        self.client = APIClient()

    def _setup_gym_org(self):
        """Helper to set up gym with organization for testing."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym = Gym.objects.create(name="Test Gym", code="test-1234")
        GymSettings.objects.create(gym=gym)
        org = Organization.objects.create(
            name="Test Org",
            owner=self.owner,
            org_type=Organization.OrgType.GYM,
        )
        gym.organization = org
        gym.save(update_fields=["organization"])

        GymMembership.objects.create(
            user=self.owner,
            gym=gym,
            role=GymMembership.Role.OWNER
        )
        GymMembership.objects.create(
            user=self.receptionist,
            gym=gym,
            role=GymMembership.Role.RECEPTIONIST
        )
        GymMembership.objects.create(
            user=self.trainer,
            gym=gym,
            role=GymMembership.Role.TRAINER
        )

        return gym, org

    def test_owner_can_create_location(self):
        """Test that owner can POST a new location."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()

        self.client.force_login(self.owner)
        response = self.client.post(
            "/api/organizations/locations/",
            {"name": "Secondary Branch", "address": "789 Oak St"},
            format="json"
        )

        assert response.status_code == 201, f"Expected 201, got {response.status_code}: {response.content}"
        assert Location.objects.filter(organization=org, name="Secondary Branch").exists()

    def test_receptionist_can_list_locations(self):
        """Test that receptionist/trainer can GET locations list."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()
        Location.objects.create(organization=org, name="Main Branch", is_primary=True)

        self.client.force_login(self.receptionist)
        response = self.client.get("/api/organizations/locations/")

        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.content}"
        # LocationViewSet returns a plain list, not paginated
        assert len(response.data) == 1

    def test_receptionist_cannot_create_location(self):
        """Test that receptionist gets 403 on POST."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()

        self.client.force_login(self.receptionist)
        response = self.client.post(
            "/api/organizations/locations/",
            {"name": "Should fail"},
            format="json"
        )

        assert response.status_code == 403, f"Expected 403, got {response.status_code}"

    def test_location_primary_switching(self):
        """Test that setting a location as primary unsets others atomically."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()
        loc1 = Location.objects.create(
            organization=org,
            name="Branch 1",
            is_primary=True,
            address="123 Main St"
        )
        loc2 = Location.objects.create(
            organization=org,
            name="Branch 2",
            address="456 Oak St"
        )

        self.client.force_login(self.owner)
        response = self.client.patch(
            f"/api/organizations/locations/{loc2.pk}/",
            {"is_primary": True},
            format="json"
        )

        assert response.status_code == 200, f"Expected 200, got {response.status_code}"

        # loc1 should now be False
        loc1.refresh_from_db()
        assert loc1.is_primary == False

        # loc2 should now be True
        loc2.refresh_from_db()
        assert loc2.is_primary == True

    def test_can_deactivate_last_location(self):
        """Test that deactivating the only location is allowed (soft delete)."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()
        primary_loc = Location.objects.create(
            organization=org,
            name="Main Branch",
            is_primary=True,
            address="123 Main St"
        )

        self.client.force_login(self.owner)
        response = self.client.delete(f"/api/organizations/locations/{primary_loc.pk}/")

        # Since this is the only location, soft-delete should succeed
        assert response.status_code == 204, f"Expected 204, got {response.status_code}"
        primary_loc.refresh_from_db()
        assert primary_loc.is_active == False

    def test_cannot_deactivate_primary_with_alternative(self):
        """Test 400 when trying to deactivate primary when there's an alternative primary."""
        from gyms.models import Gym, GymMembership, GymSettings

        gym, org = self._setup_gym_org()
        primary_loc = Location.objects.create(
            organization=org,
            name="Main Branch",
            is_primary=True,
            address="123 Main St"
        )
        second_loc = Location.objects.create(
            organization=org,
            name="Second Branch",
            is_primary=False,
            address="456 Oak St"
        )

        self.client.force_login(self.owner)
        response = self.client.delete(f"/api/organizations/locations/{primary_loc.pk}/")

        # Should return 400 because there's an active non-primary location
        # but no other primary location
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        primary_loc.refresh_from_db()
        # Primary should still be active
        assert primary_loc.is_active == True
        # Second location should still be active
        second_loc.refresh_from_db()
        assert second_loc.is_active == True

    def test_cross_tenant_isolation(self):
        """Test that Org A owner cannot access Org B's locations."""
        from gyms.models import Gym, GymMembership, GymSettings

        # Create two organizations
        org_a = Organization.objects.create(
            name="Org A",
            owner=self.owner,
            org_type=Organization.OrgType.GYM,
        )
        gym_a = Gym.objects.create(name="Gym A", code="gym-a")
        gym_a.organization = org_a
        gym_a.save(update_fields=["organization"])
        GymSettings.objects.create(gym=gym_a)
        GymMembership.objects.create(
            user=self.owner,
            gym=gym_a,
            role=GymMembership.Role.OWNER
        )

        # Create Org B with different owner
        other_owner = User.objects.create_user(
            email="other@example.com",
            full_name="Other User",
            password="testpass123"
        )
        org_b = Organization.objects.create(
            name="Org B",
            owner=other_owner,
            org_type=Organization.OrgType.GYM,
        )
        gym_b = Gym.objects.create(name="Gym B", code="gym-b")
        gym_b.organization = org_b
        gym_b.save(update_fields=["organization"])
        GymSettings.objects.create(gym=gym_b)
        GymMembership.objects.create(
            user=other_owner,
            gym=gym_b,
            role=GymMembership.Role.OWNER
        )

        # Create a location in Org B
        loc_b = Location.objects.create(
            organization=org_b,
            name="Branch B1",
            is_primary=True
        )

        # Owner of Org A should get 404 when trying to access Org B's location
        self.client.force_login(self.owner)
        response = self.client.get(f"/api/organizations/locations/{loc_b.pk}/")

        assert response.status_code == 404, f"Expected 404, got {response.status_code}"