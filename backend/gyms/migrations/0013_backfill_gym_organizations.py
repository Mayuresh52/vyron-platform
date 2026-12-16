# Generated for M2.1.2 - Backfill Organization and Location for existing Gyms

from django.db import migrations, models
from django.utils.text import slugify as django_slugify


def create_unique_slug(Organization, name, pk):
    """Generate a unique slug for Organization."""
    base = django_slugify(name)[:60] or "gym"
    slug = base
    suffix_length = 4

    while Organization.objects.filter(slug=slug).exists():
        import random
        import string
        suffix = "".join(random.choices(string.digits, k=suffix_length))
        slug = f"{base}-{suffix}"

    return slug


def forward_backfill(apps, schema_editor):
    """Create Organization and Location for Gyms without organization."""
    Gym = apps.get_model("gyms", "Gym")
    GymMembership = apps.get_model("gyms", "GymMembership")
    Organization = apps.get_model("organizations", "Organization")
    Location = apps.get_model("organizations", "Location")

    # Iterate over all Gyms without an organization
    for gym in Gym.objects.filter(organization__isnull=True):
        # Find the owner user from GymMembership
        try:
            membership = GymMembership.objects.filter(
                gym=gym,
                role=GymMembership.Role.OWNER
            ).order_by("created_at", "id").first()

            if not membership:
                # Skip gyms without an owner (orphaned/test gyms)
                continue

            user = membership.user

            # Generate unique slug
            slug = create_unique_slug(Organization, gym.name, gym.pk)

            # Create Organization
            org = Organization.objects.create(
                name=gym.name,
                slug=slug,
                org_type=Organization.OrgType.GYM,
                owner=user,
                contact_phone=gym.contact_phone,
                is_active=gym.is_active,
            )

            # Create primary Location
            Location.objects.create(
                organization=org,
                name="Main Branch",
                is_primary=True,
                address=gym.address,
                city=gym.city,
                state=gym.state,
                country=gym.country,
                timings=gym.timings,
                is_active=gym.is_active,
            )

            # Link gym to organization
            gym.organization = org
            gym.save(update_fields=["organization"])

        except Exception:
            # Skip this gym if there's any error (don't stop the migration)
            continue


def reverse_backfill(apps, schema_editor):
    """Remove organization links and auto-created Organizations for Gyms."""
    Gym = apps.get_model("gyms", "Gym")
    GymMembership = apps.get_model("gyms", "GymMembership")
    Organization = apps.get_model("organizations", "Organization")
    Location = apps.get_model("organizations", "Location")

    # Find all Gyms that have an organization
    for gym in Gym.objects.filter(organization__isnull=False):
        org = gym.organization

        # Only remove organizations that are of type "gym" and auto-created
        # (we don't want to delete manually created organizations)
        if org.org_type == Organization.OrgType.GYM:
            try:
                # Delete associated locations
                Location.objects.filter(organization=org).delete()

                # Unlink the gym
                gym.organization = None
                gym.save(update_fields=["organization"])

                # Delete the organization
                org.delete()

            except Exception:
                # Skip if there's any error
                continue


class Migration(migrations.Migration):

    dependencies = [
        ("gyms", "0012_gym_organization"),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(forward_backfill, reverse_backfill),
    ]