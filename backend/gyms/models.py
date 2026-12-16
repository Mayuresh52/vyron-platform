import os
import secrets
import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils.text import slugify


def generate_gym_code(name):
    """Make a readable unique code such as 'ironworks-4821'."""
    base = slugify(name)[:30] or "gym"
    while True:
        code = f"{base}-{secrets.randbelow(9000) + 1000}"
        if not Gym.objects.filter(code=code).exists():
            return code


def gym_logo_path(instance, filename):
    """Random file name, so nobody can guess another gym's logo URL."""
    ext = os.path.splitext(filename)[1].lower()
    return f"gym_logos/{instance.pk}/{uuid.uuid4().hex}{ext}"


class Gym(models.Model):
    """One tenant: a single gym's workspace."""

    name = models.CharField(max_length=150)
    # Identifies the gym in URLs and invitations. NOT a password or credential.
    code = models.CharField(max_length=50, unique=True, blank=True)
    organization = models.OneToOneField(
        "organizations.Organization",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="gym_profile",
        help_text="Optional: link to an Organization for unified profile",
    )
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=2, default="IN")
    contact_phone = models.CharField(max_length=20, blank=True)  # ISO 3166 code
    gst_number = models.CharField(max_length=15, blank=True)  # optional GSTIN
    gst_rate = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(40)],
    )  # percent; 0 means no tax lines on receipts
    timings = models.CharField(max_length=255, blank=True)
    # Owner-editable rules and messages (saved now; the app starts using them in the next step).
    wa_templates = models.JSONField(default=dict, blank=True)  # only edited templates are stored
    expiring_days = models.PositiveSmallIntegerField(default=7)
    grace_days = models.PositiveSmallIntegerField(default=0)
    block_on_dues = models.BooleanField(default=False)      # e.g. "Mon-Sat 6am-10pm"
    # Owner-editable access: only switches that differ from the defaults are stored.
    role_permissions = models.JSONField(default=dict, blank=True)
    logo = models.ImageField(upload_to=gym_logo_path, blank=True)
    # Automatic WhatsApp (paid Business API). Everything is OFF until the owner turns it on.
    auto_wa_enabled = models.BooleanField(default=False)
    auto_wa_expired = models.BooleanField(default=False)
    auto_wa_test_mode = models.BooleanField(default=True)
    card_checkin_enabled = models.BooleanField(default=False)  # RFID card check-in, owner switch
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = generate_gym_code(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.code})"


class GymSettings(models.Model):
    """Per-gym configuration. India-first defaults, but nothing is hard-coded."""

    gym = models.OneToOneField(Gym, on_delete=models.CASCADE, related_name="settings")
    currency = models.CharField(max_length=3, default="INR")  # ISO 4217 code
    timezone = models.CharField(max_length=64, default="Asia/Kolkata")  # IANA name
    date_format = models.CharField(max_length=20, default="DD-MM-YYYY")

    def __str__(self):
        return f"Settings for {self.gym.name}"


class GymMembership(models.Model):
    """Links one user to one gym and says what role they have there."""

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        RECEPTIONIST = "receptionist", "Receptionist"
        TRAINER = "trainer", "Trainer"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships"
    )
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=20, choices=Role.choices)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # A person can't have two rows for the same gym.
            models.UniqueConstraint(fields=["user", "gym"], name="unique_user_per_gym"),
            # MVP rule: a person can have only ONE active gym at a time.
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(is_active=True),
                name="one_active_gym_per_user",
            ),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.role} @ {self.gym.name}"
from .wa_log import WhatsAppMessageLog  # noqa: F401,E402