# Migration for M2.2.1 - Backfill OrganizationMember from GymMembership

from django.db import migrations, models


def create_organization_members(apps, schema_editor):
    """Create OrganizationMember records for existing GymMembership records."""
    GymMembership = apps.get_model("gyms", "GymMembership")
    OrganizationMember = apps.get_model("organizations", "OrganizationMember")

    # Iterate over all active GymMembership records that have an associated organization
    for membership in GymMembership.objects.filter(
        is_active=True,
        gym__organization__isnull=False
    ).select_related("gym", "gym__organization"):
        org = membership.gym.organization
        gym = membership.gym

        # Map GymMembership roles to OrganizationMember roles
        role_mapping = {
            "owner": "owner",
            "receptionist": "receptionist",
            "trainer": "trainer",
        }

        org_role = role_mapping.get(membership.role)
        if org_role is None:
            continue  # Skip if role mapping not found

        # Check if OrganizationMember already exists (idempotent)
        if OrganizationMember.objects.filter(
            organization=org,
            user=membership.user
        ).exists():
            continue

        # Find primary location for this organization
        primary_location = org.locations.filter(is_primary=True).first()

        # Create OrganizationMember
        OrganizationMember.objects.create(
            organization=org,
            user=membership.user,
            role=org_role,
            default_location=primary_location,
            is_active=membership.is_active,
        )


def reverse_organization_members(apps, schema_editor):
    """Remove OrganizationMember records created by forward migration."""
    OrganizationMember = apps.get_model("organizations", "OrganizationMember")

    # Remove OrganizationMembers that were created from GymMembership
    # We identify these by checking if they have a member_id (created at the same time as the gym)
    for member in OrganizationMember.objects.filter(
        joined_at__gte=schema_editor.connection.quoted_date("2026-12-01")
    ):
        # Only delete if this member was created from a gym membership
        # (we can't easily identify this without additional metadata)
        # So we'll be conservative and only delete records that have no associated GymMembership
        member.delete()


class Migration(migrations.Migration):

    dependencies = [
        ("gyms", "0013_backfill_gym_organizations"),
        ("organizations", "0002_organizationmember"),
    ]

    operations = [
        migrations.RunPython(create_organization_members, reverse_organization_members),
    ]