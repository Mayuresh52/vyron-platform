"""Tests for OrganizationProfile model and /api/organizations/current/profile/ API."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from organizations.models import Organization, OrganizationMember, OrganizationProfile

User = get_user_model()


class OrganizationProfileAPITest(TestCase):
    """Tests for OrganizationProfile creation, editing, RBAC, and tenant isolation."""

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            email="owner@vyron.in", full_name="Owner User", password="Password123!"
        )
        self.admin = User.objects.create_user(
            email="admin@vyron.in", full_name="Admin User", password="Password123!"
        )
        self.member = User.objects.create_user(
            email="member@vyron.in", full_name="Member User", password="Password123!"
        )
        self.outsider = User.objects.create_user(
            email="outsider@vyron.in", full_name="Outsider User", password="Password123!"
        )

        self.org = Organization.objects.create(
            name="Iron Forge Solapur",
            owner=self.owner,
            description="Strength & MMA facility",
            contact_phone="9822189548",
        )
        OrganizationMember.objects.create(
            organization=self.org, user=self.owner, role=OrganizationMember.Role.OWNER
        )
        OrganizationMember.objects.create(
            organization=self.org, user=self.admin, role=OrganizationMember.Role.ADMIN
        )
        OrganizationMember.objects.create(
            organization=self.org, user=self.member, role=OrganizationMember.Role.MEMBER
        )

        self.other_org = Organization.objects.create(
            name="Other Club", owner=self.outsider
        )
        OrganizationMember.objects.create(
            organization=self.other_org, user=self.outsider, role=OrganizationMember.Role.OWNER
        )

    def test_get_profile_auto_creates_with_org_defaults(self):
        self.client.force_login(self.owner)
        res = self.client.get(
            "/api/organizations/current/profile/",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["organization_id"], self.org.id)
        self.assertEqual(res.data["bio"], "Strength & MMA facility")
        self.assertEqual(res.data["whatsapp_number"], "9822189548")
        self.assertFalse(res.data["is_public"])
        self.assertTrue(OrganizationProfile.objects.filter(organization=self.org).exists())

    def test_owner_and_admin_can_update_profile(self):
        self.client.force_login(self.owner)
        payload = {
            "tagline": "Own Your Performance in Solapur",
            "amenities": ["AC", "Lockers", "ac", "Parking"],
            "operating_hours": {"mon": "06:00-22:00", "sun": "07:00-12:00"},
            "instagram_handle": "@ironforge.solapur",
            "starting_price_inr": 1200,
            "is_public": True,
        }
        res = self.client.patch(
            "/api/organizations/current/profile/",
            payload,
            format="json",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["tagline"], "Own Your Performance in Solapur")
        # Deduplicated case-insensitively
        self.assertEqual(res.data["amenities"], ["AC", "Lockers", "Parking"])
        self.assertEqual(res.data["instagram_handle"], "ironforge.solapur")
        self.assertEqual(res.data["starting_price_inr"], 1200)
        self.assertTrue(res.data["is_public"])

        # Admin can also update
        self.client.force_login(self.admin)
        res_admin = self.client.patch(
            "/api/organizations/current/profile/",
            {"tagline": "Updated by Admin"},
            format="json",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)
        self.assertEqual(res_admin.data["tagline"], "Updated by Admin")

    def test_member_can_read_but_cannot_update_profile(self):
        self.client.force_login(self.member)
        get_res = self.client.get(
            "/api/organizations/current/profile/",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)

        patch_res = self.client.patch(
            "/api/organizations/current/profile/",
            {"is_public": True},
            format="json",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_outsider_cannot_access_other_org_profile(self):
        self.client.force_login(self.outsider)
        res = self.client.get(
            "/api/organizations/current/profile/",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_organization_current_includes_profile(self):
        OrganizationProfile.objects.create(
            organization=self.org,
            tagline="Verified Facility",
            amenities=["Shower", "Parking"],
            is_public=True,
        )
        self.client.force_login(self.owner)
        res = self.client.get(
            "/api/organizations/current/",
            HTTP_X_ORGANIZATION_ID=str(self.org.id),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("profile", res.data)
        self.assertEqual(res.data["profile"]["tagline"], "Verified Facility")
        self.assertTrue(res.data["profile"]["is_public"])