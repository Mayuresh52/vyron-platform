import secrets

from django.conf import settings
from django.db import models
from django.db.models import Q

from gyms.tenancy import TenantOwnedModel


def generate_qr_token():
    """24 random hex characters for a member's QR pass. Never guessable, never in lists."""
    return secrets.token_hex(12)


def generate_public_token():
    """Private link token for the member's public points page. Longer than the QR code."""
    return secrets.token_urlsafe(18)


class Member(TenantOwnedModel):
    """A person who trains at a gym. Not a login user."""

    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"
        OTHER = "other", "Other"

    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    gender = models.CharField(max_length=10, choices=Gender.choices, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    address = models.CharField(max_length=255, blank=True)
    emergency_contact = models.CharField(max_length=150, blank=True)
    # Members are deactivated, never deleted, so their history survives.
    is_active = models.BooleanField(default=True)
    cp_balance = models.IntegerField(default=0)  # cached total of the CP ledger
    # Secret scan code for the QR / barcode pass. Random and unique; never sent in lists.
    qr_token = models.CharField(max_length=32, unique=True, default=generate_qr_token, editable=False)
    # Number printed or stored on an RFID card or tag. Empty means no card.
    card_number = models.CharField(max_length=20, null=True, blank=True)
    # Private link to the public "my points" page. Empty until first needed; clearing it revokes the link.
    public_token = models.CharField(max_length=32, unique=True, null=True, blank=True, editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    # Link to global user account for self-service claim & cross-org profile
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="member_profiles",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["full_name"]
        constraints = [
            # Phone is unique inside one gym, not across all gyms.
            models.UniqueConstraint(
                fields=["gym", "phone"], name="unique_member_phone_per_gym"
            ),
            # A card belongs to one member per gym (members without a card are ignored).
            models.UniqueConstraint(
                fields=["gym", "card_number"],
                condition=Q(card_number__isnull=False),
                name="unique_member_card_per_gym",
            ),
            # A user can only link to one ACTIVE member profile per gym.
            models.UniqueConstraint(
                fields=["gym", "user"],
                condition=Q(user__isnull=False) & Q(is_active=True),
                name="unique_linked_user_per_gym",
            ),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.gym.name})"
from attendance.models import Attendance  # noqa: F401,E402    