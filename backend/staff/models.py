
from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from gyms.models import Gym


class Invitation(models.Model):

    class Role(models.TextChoices):
        RECEPTIONIST = "receptionist", "Receptionist"
        TRAINER = "trainer", "Trainer"

    gym = models.ForeignKey(
        Gym,
        on_delete=models.CASCADE,
        related_name="invitations",
    )

    email = models.EmailField()

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
    )

    token_hash = models.CharField(
        max_length=64,
        unique=True,
    )

    expires_at = models.DateTimeField()

    accepted_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="sent_gym_invitations",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["gym", "email"],
                name="staff_inv_gym_email_idx",
            ),
        ]

    @property
    def is_expired(self):
        return timezone.now() >= self.expires_at

    @property
    def is_accepted(self):
        return self.accepted_at is not None

    def __str__(self):
        return f"{self.email} - {self.role} ({self.gym.name})"
