from django.conf import settings
from django.db import models
from django.db.models import Q

from gyms.tenancy import TenantOwnedModel


class TrainerAssignment(TenantOwnedModel):
    """Says which trainer looks after which member.

    Never deleted: unassigning sets is_active=False, so history is kept.
    """

    member = models.ForeignKey(
        "members.Member",
        on_delete=models.PROTECT,
        related_name="trainer_assignments",
    )
    trainer = models.ForeignKey(
        "gyms.GymMembership",
        on_delete=models.PROTECT,
        related_name="trainer_assignments",
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="+",
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    unassigned_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [
            # A member can have only ONE active trainer at a time.
            models.UniqueConstraint(
                fields=["member"],
                condition=Q(is_active=True),
                name="one_active_trainer_per_member",
            ),
        ]
        indexes = [
            models.Index(fields=["gym", "trainer", "is_active"]),
        ]

    def __str__(self):
        return f"{self.member_id} -> {self.trainer_id} (active={self.is_active})"