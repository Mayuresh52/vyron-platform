from django.conf import settings
from django.db import models

from gyms.tenancy import TenantOwnedModel


class Attendance(TenantOwnedModel):
    """One gym visit. Created by check-in, removed only by the owner."""

    class Method(models.TextChoices):
        MANUAL = "manual", "Manual"
        QR = "qr", "QR / barcode"
        CARD = "card", "RFID card"
        DEVICE = "device", "Biometric device"  # reserved for the future fingerprint step

    member = models.ForeignKey(
        "members.Member", on_delete=models.PROTECT, related_name="attendances"
    )
    checked_in_at = models.DateTimeField(auto_now_add=True)  # UTC instant
    # The gym-local calendar day, which is what "one check-in per day" means.
    date = models.DateField()
    # True only when the member had no active subscription and staff overrode.
    was_override = models.BooleanField(default=False)
    # How the visit was recorded. Existing rows become "manual", which is correct.
    method = models.CharField(
        max_length=10, choices=Method.choices, default=Method.MANUAL
    )
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        ordering = ["-checked_in_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["gym", "member", "date"], name="one_checkin_per_member_per_day"
            ),
        ]
        indexes = [
            # Daily attendance counts and reports filter by gym and date.
            models.Index(fields=["gym", "date"]),
        ]

    def __str__(self):
        return f"{self.member.full_name} on {self.date}"