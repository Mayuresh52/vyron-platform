"""Tests for public unauthenticated discovery API (/api/discover/)."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from organizations.models import Location, Organization, OrganizationProfile
from sports.models import OrganizationSport, Sport

User = get_user_model()


class PublicDiscoveryAPITest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner1 = User.objects.create_user(
            email="o1@vyron.in", full_name="Owner One", password="Password123!"
        )
        self.owner2 = User.objects.create_user(
            email="o2@vyron.in", full_name="Owner Two", password="Password123!"
        )

        self.public_org = Organization.objects.create(
            name="Apex MMA & Gym Solapur",
            org_type=Organization.OrgType.GYM,
            owner=self.owner1,
            is_verified=True,
        )
        Location.objects.create(
            organization=self.public_org,
            name="Main Branch",
            is_primary=True,
            address="Boramani Naka Road",
            city="Solapur",
            state="Maharashtra",
        )
        OrganizationProfile.objects.create(
            organization=self.public_org,
            tagline="Strength, Combat & Conditioning",
            amenities=["AC", "Lockers", "Parking"],
            whatsapp_number="9822189548",
            starting_price_inr=1500,
            is_public=True,
        )

        self.private_org = Organization.objects.create(
            name="Stealth Private Club",
            owner=self.owner2,
        )
        OrganizationProfile.objects.create(
            organization=self.private_org,
            tagline="Hidden",
            is_public=False,
        )

        self.mma_sport = Sport.objects.filter(slug="mma-boxing").first() or Sport.objects.create(
            name="MMA & Boxing", slug="mma-boxing", category=Sport.Category.COMBAT_MMA
        )
        OrganizationSport.objects.create(
            organization=self.public_org, sport=self.mma_sport, is_primary=True
        )

    def test_discover_list_returns_only_public_orgs(self):
        res = self.client.get("/api/discover/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        slugs = [item["slug"] for item in res.data]
        self.assertIn(self.public_org.slug, slugs)
        self.assertNotIn(self.private_org.slug, slugs)

    def test_discover_filters_by_city_sport_and_amenity(self):
        res_match = self.client.get(
            "/api/discover/",
            {"city": "Solapur", "sport": "mma-boxing", "amenity": "ac"},
        )
        self.assertEqual(res_match.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_match.data), 1)
        self.assertEqual(res_match.data[0]["slug"], self.public_org.slug)

        res_miss = self.client.get("/api/discover/", {"city": "Pune"})
        self.assertEqual(res_miss.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_miss.data), 0)

    def test_discover_detail_by_slug_and_404_for_private(self):
        res_ok = self.client.get(f"/api/discover/{self.public_org.slug}/")
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(res_ok.data["name"], "Apex MMA & Gym Solapur")
        self.assertEqual(res_ok.data["starting_price_inr"], 1500)
        self.assertEqual(res_ok.data["locations"][0]["city"], "Solapur")
        self.assertEqual(res_ok.data["sports"][0]["slug"], "mma-boxing")

        res_hidden = self.client.get(f"/api/discover/{self.private_org.slug}/")
        self.assertEqual(res_hidden.status_code, status.HTTP_404_NOT_FOUND)