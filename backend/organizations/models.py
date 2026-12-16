import random
import string

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils.text import slugify


class Organization(models.Model):
    """A sports/fitness organization that can have multiple locations (branches)."""

    class OrgType(models.TextChoices):
        GYM = "gym", "Gym"
        CLUB = "club", "Sports Club"
        ACADEMY = "academy", "Sports Academy"
        FACILITY = "facility", "Sports Facility / Turf"
        STUDIO = "studio", "Fitness / Yoga Studio"
        COACH = "coach", "Independent Coach"

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=80, unique=True, blank=True)
    org_type = models.CharField(
        max_length=20,
        choices=OrgType.choices,
        default=OrgType.GYM,
        help_text="Type of sports/fitness organization",
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="owned_organizations",
    )
    description = models.TextField(blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=20, blank=True)
    is_verified = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.name)[:64]
            if not base_slug:
                base_slug = "organization"

            self.slug = base_slug
            suffix_length = 4

            while Organization.objects.filter(slug=self.slug).exists():
                suffix = "".join(random.choices(string.digits, k=suffix_length))
                self.slug = f"{base_slug}-{suffix}"

        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Organization"
        verbose_name_plural = "Organizations"
        ordering = ["-created_at"]


class Location(models.Model):
    """A physical location/branch of an organization."""

    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="locations",
    )
    name = models.CharField(max_length=150, help_text="e.g., Main Branch, Downtown")
    is_primary = models.BooleanField(default=False, help_text="Primary location for the organization")
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)
    pincode = models.CharField(max_length=12, blank=True)
    country = models.CharField(max_length=2, default="IN")
    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    timings = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.organization.name})"

    class Meta:
        verbose_name = "Location"
        verbose_name_plural = "Locations"
        ordering = ["-is_primary", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization"],
                condition=Q(is_primary=True),
                name="one_primary_location_per_org",
            ),
        ]


class OrganizationMember(models.Model):
    """Links a user to an organization with a specific role."""

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        ADMIN = "admin", "Admin"
        RECEPTIONIST = "receptionist", "Receptionist"
        TRAINER = "trainer", "Trainer"
        COACH = "coach", "Coach"
        MEMBER = "member", "Member"
        CONSUMER = "consumer", "Consumer"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="organization_memberships",
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        help_text="Role of the user within this organization",
    )
    default_location = models.ForeignKey(
        Location,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="default_members",
        help_text="Location the user defaults to (e.g., their home gym)",
    )
    is_active = models.BooleanField(default=True)
    joined_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.email} - {self.role} @ {self.organization.name}"

    class Meta:
        verbose_name = "Organization Member"
        verbose_name_plural = "Organization Members"
        ordering = ["-joined_at"]
        indexes = [
            models.Index(fields=["user", "is_active"]),
            models.Index(fields=["organization", "role", "is_active"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "user"],
                name="unique_user_per_organization",
            ),
        ]


class OrganizationProfile(models.Model):
    """Public-facing discovery profile, amenities, media, and hours for an Organization."""

    organization = models.OneToOneField(
        Organization,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    tagline = models.CharField(max_length=160, blank=True)
    bio = models.TextField(blank=True)
    logo_url = models.URLField(max_length=500, blank=True)
    cover_image_url = models.URLField(max_length=500, blank=True)
    gallery_urls = models.JSONField(default=list, blank=True)
    amenities = models.JSONField(
        default=list,
        blank=True,
        help_text="List of amenity keys/labels e.g. ['parking', 'lockers', 'ac', 'shower', 'cafe']",
    )
    operating_hours = models.JSONField(
        default=dict,
        blank=True,
        help_text="Day-wise schedule e.g. {'mon': '06:00-22:00', 'sun': 'Closed'}",
    )
    whatsapp_number = models.CharField(max_length=20, blank=True)
    instagram_handle = models.CharField(max_length=80, blank=True)
    website_url = models.URLField(max_length=300, blank=True)
    starting_price_inr = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Optional starting monthly/session fee in INR for public discovery",
    )
    is_public = models.BooleanField(
        default=False,
        help_text="Whether this organization appears in the public VYRON directory",
    )
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Profile: {self.organization.name} ({'Public' if self.is_public else 'Private'})"

    class Meta:
        verbose_name = "Organization Profile"
        verbose_name_plural = "Organization Profiles"