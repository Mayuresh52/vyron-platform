from django.db import models
from django.db.models import Q


class Sport(models.Model):
    """Platform-wide sport/discipline catalog."""

    class Category(models.TextChoices):
        STRENGTH_FITNESS = "strength_fitness", "Strength & Fitness"
        COMBAT_MMA = "combat_mma", "Combat & MMA"
        COURT_RACQUET = "court_racquet", "Court & Racquet"
        TURF_FIELD = "turf_field", "Turf & Field"
        AQUATICS = "aquatics", "Aquatics"
        MIND_BODY = "mind_body", "Mind & Body"
        OTHER = "other", "Other"

    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=80, unique=True)
    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.OTHER,
    )
    icon = models.CharField(max_length=50, blank=True, help_text="Lucide icon key")
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name = "Sport"
        verbose_name_plural = "Sports"


class OrganizationSport(models.Model):
    """Links an organization to a sport it offers."""

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="org_sports",
    )
    sport = models.ForeignKey(
        Sport,
        on_delete=models.PROTECT,
        related_name="organization_links",
    )
    is_primary = models.BooleanField(default=False)
    notes = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.organization.name} - {self.sport.name}"

    class Meta:
        ordering = ["-is_primary", "sport__display_order", "sport__name"]
        verbose_name = "Organization Sport"
        verbose_name_plural = "Organization Sports"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "sport"],
                name="unique_sport_per_org",
            ),
        ]