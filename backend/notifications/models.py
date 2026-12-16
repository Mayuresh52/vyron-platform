from django.conf import settings
from django.db import models

from gyms.tenancy import TenantOwnedModel


class Notification(TenantOwnedModel):
    """A message for the gym owner, e.g. 'receptionist changed a plan'."""

    kind = models.CharField(max_length=30)
    message = models.CharField(max_length=300)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["gym", "is_read"])]

    def __str__(self):
        return self.message