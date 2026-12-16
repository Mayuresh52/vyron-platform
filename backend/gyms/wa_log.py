from django.db import models


class WhatsAppMessageLog(models.Model):
    """One automatic WhatsApp message. In dry-run mode: one that WOULD have been sent."""

    DRY_RUN = "dry_run"

    gym = models.ForeignKey("gyms.Gym", on_delete=models.CASCADE, related_name="wa_logs")
    member = models.ForeignKey("members.Member", on_delete=models.PROTECT, related_name="+")
    subscription = models.ForeignKey(
        "memberships.MemberSubscription", on_delete=models.PROTECT, related_name="+"
    )
    kind = models.CharField(max_length=20)  # "expired" for now
    status = models.CharField(max_length=20, default=DRY_RUN)
    phone = models.CharField(max_length=20)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            # The same expiry is logged only once per status.
            models.UniqueConstraint(
                fields=["subscription", "kind", "status"],
                name="one_wa_log_per_sub_kind_status",
            ),
        ]

    def __str__(self):
        return f"{self.kind} to {self.phone} ({self.status})"