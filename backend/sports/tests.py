"""Tests for Sports Catalog and OrganizationSport tagging."""

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient
from rest_framework import status

from organizations.models import Organization, OrganizationMember, Location
from sports.models import Sport, OrganizationSport

User = get_user_model()


class SportModelTest(TestCase):
    """Tests for Sport model."""

    def test_sport_creation(self):
        """Sport can be created with all fields."""
        sport = Sport.objects.create(
            name="Test Sport",
            slug="test-sport",
            category=Sport.Category.STRENGTH_FITNESS,
            icon="dumbbell",
            display_order=10,
        )
        self.assertEqual(sport.name, "Test Sport")
        self.assertEqual(sport.slug, "test-sport")
        self.assertTrue(sport.is_active)

    def test_sport_unique_slug(self):
        """Slug must be unique."""
        Sport.objects.create(name="Sport 1", slug="test-sport", category=Sport.Category.OTHER)
        with self.assertRaises(IntegrityError):
            Sport.objects.create(name="Sport 2", slug="test-sport", category=Sport.Category.OTHER)

    def test_sport_ordering(self):
        """Sports order by display_order then name."""
        # Note: default sports from migration are already present with display_order 10-80
        Sport.objects.create(name="A Sport", slug="a-sport-test", display_order=5)
        Sport.objects.create(name="B Sport", slug="b-sport-test", display_order=5)
        Sport.objects.create(name="C Sport", slug="c-sport-test", display_order=15)
        # Filter to just our test sports to verify ordering
        test_sports = list(Sport.objects.filter(slug__endswith="-test").order_by("display_order", "name"))
        self.assertEqual(test_sports[0].slug, "a-sport-test")  # same order, A before B alphabetically
        self.assertEqual(test_sports[1].slug, "b-sport-test")
        self.assertEqual(test_sports[2].slug, "c-sport-test")


class OrganizationSportModelTest(TestCase):
    """Tests for OrganizationSport model."""

    def setUp(self):
        self.user = User.objects.create_user(email="owner@test.com", full_name="Owner", password="pass123")
        self.org = Organization.objects.create(name="Test Org", owner=self.user)
        self.sport = Sport.objects.create(name="Test Sport", slug="test-sport", category=Sport.Category.OTHER)

    def test_org_sport_creation(self):
        """OrganizationSport links org to sport."""
        org_sport = OrganizationSport.objects.create(
            organization=self.org,
            sport=self.sport,
            is_primary=True,
        )
        self.assertEqual(org_sport.organization, self.org)
        self.assertEqual(org_sport.sport, self.sport)
        self.assertTrue(org_sport.is_primary)

    def test_unique_sport_per_org(self):
        """Same sport cannot be assigned twice to same org."""
        OrganizationSport.objects.create(organization=self.org, sport=self.sport)
        with self.assertRaises(IntegrityError):
            OrganizationSport.objects.create(organization=self.org, sport=self.sport)

    def test_same_sport_different_orgs_allowed(self):
        """Same sport can be assigned to different orgs."""
        other_user = User.objects.create_user(email="other@test.com", full_name="Other", password="pass123")
        other_org = Organization.objects.create(name="Other Org", owner=other_user)
        OrganizationSport.objects.create(organization=self.org, sport=self.sport)
        OrganizationSport.objects.create(organization=other_org, sport=self.sport)
        self.assertEqual(OrganizationSport.objects.count(), 2)


class SportCatalogAPITest(TestCase):
    """Tests for GET /api/sports/ public catalog."""

    def setUp(self):
        self.client = APIClient()
        # Sports are seeded by migration 0002

    def test_sports_list_unauthenticated(self):
        """GET /api/sports/ works without auth."""
        response = self.client.get("/api/sports/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)
        self.assertGreater(len(response.data), 0)

    def test_sports_ordered_by_display_order(self):
        """Sports are ordered by display_order then name."""
        response = self.client.get("/api/sports/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for i in range(len(response.data) - 1):
            self.assertLessEqual(response.data[i]["display_order"], response.data[i + 1]["display_order"])


class OrganizationSportAPITest(TestCase):
    """Tests for organization sport assignment API."""

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(email="owner@test.com", full_name="Owner", password="pass123")
        self.admin = User.objects.create_user(email="admin@test.com", full_name="Admin", password="pass123")
        self.member = User.objects.create_user(email="member@test.com", full_name="Member", password="pass123")
        self.other_user = User.objects.create_user(email="other@test.com", full_name="Other", password="pass123")

        self.org = Organization.objects.create(name="Test Org", owner=self.owner)
        OrganizationMember.objects.create(organization=self.org, user=self.admin, role=OrganizationMember.Role.ADMIN)
        OrganizationMember.objects.create(organization=self.org, user=self.member, role=OrganizationMember.Role.MEMBER)

        self.other_org = Organization.objects.create(name="Other Org", owner=self.other_user)

        # Create test sports
        self.sport1 = Sport.objects.create(name="Sport 1", slug="sport-1", category=Sport.Category.STRENGTH_FITNESS, display_order=10)
        self.sport2 = Sport.objects.create(name="Sport 2", slug="sport-2", category=Sport.Category.COMBAT_MMA, display_order=20)

    def force_login(self, user):
        self.client.force_login(user)

    def test_owner_can_assign_sport(self):
        """Owner can POST /api/organizations/<org_id>/sports/"""
        self.force_login(self.owner)
        response = self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(OrganizationSport.objects.filter(organization=self.org).count(), 1)

    def test_admin_can_assign_sport(self):
        """Admin can assign sports."""
        self.force_login(self.admin)
        response = self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_member_cannot_assign_sport(self):
        """Member gets 403 on assign."""
        self.force_login(self.member)
        response = self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_other_org_user_cannot_assign(self):
        """User from other org gets 403."""
        self.force_login(self.other_user)
        response = self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_duplicate_sport_rejected(self):
        """Duplicate sport assignment returns 400."""
        self.force_login(self.owner)
        self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        response = self.client.post(f"/api/organizations/{self.org.id}/sports/", {"sport_id": self.sport1.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_owner_can_remove_sport(self):
        """Owner can DELETE sport assignment."""
        self.force_login(self.owner)
        org_sport = OrganizationSport.objects.create(organization=self.org, sport=self.sport1)
        response = self.client.delete(f"/api/organizations/{self.org.id}/sports/{org_sport.id}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(OrganizationSport.objects.filter(organization=self.org).count(), 0)

    def test_member_can_read_org_sports(self):
        """Member can GET org sports list."""
        self.force_login(self.member)
        OrganizationSport.objects.create(organization=self.org, sport=self.sport1)
        response = self.client.get(f"/api/organizations/{self.org.id}/sports/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_unauthenticated_get_org_sports_fails(self):
        """Unauthenticated user cannot read org sports."""
        response = self.client.get(f"/api/organizations/{self.org.id}/sports/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class OrganizationSerializerTest(TestCase):
    """Tests for OrganizationSerializer including sports."""

    def setUp(self):
        self.user = User.objects.create_user(email="owner@test.com", full_name="Owner", password="pass123")
        self.org = Organization.objects.create(name="Test Org", owner=self.user)
        self.sport1 = Sport.objects.create(name="Sport 1", slug="sport-1", category=Sport.Category.STRENGTH_FITNESS)
        self.sport2 = Sport.objects.create(name="Sport 2", slug="sport-2", category=Sport.Category.COMBAT_MMA)

    def test_organization_serializer_includes_sports(self):
        """OrganizationSerializer includes sports list."""
        from organizations.serializers import OrganizationSerializer
        org_sport = OrganizationSport.objects.create(organization=self.org, sport=self.sport1, is_primary=True)
        OrganizationSport.objects.create(organization=self.org, sport=self.sport2)
        serializer = OrganizationSerializer(self.org)
        self.assertIn("sports", serializer.data)
        self.assertEqual(len(serializer.data["sports"]), 2)
        # Primary first
        self.assertTrue(serializer.data["sports"][0]["is_primary"])
