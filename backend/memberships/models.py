from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q

from gyms.tenancy import TenantOwnedModel


class MembershipPlan(TenantOwnedModel):
    """A plan a gym sells to its members, e.g. Monthly or Quarterly."""

    name = models.CharField(max_length=100)
    duration_days = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(0)]
    )
    is_active = models.BooleanField(default=True)  # cached total of the CP ledger
    bonus_cp = models.PositiveIntegerField(default=0)  # CP given when fully paid
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # Plan names are unique inside one gym, not across all gyms.
            models.UniqueConstraint(
                fields=["gym", "name"], name="unique_plan_name_per_gym"
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.gym.name})"


class MemberSubscription(TenantOwnedModel):
    """One purchase of a plan by a member. Created, then cancelled, never edited."""

    member = models.ForeignKey(
        "members.Member", on_delete=models.PROTECT, related_name="subscriptions"
    )
    plan = models.ForeignKey(
        MembershipPlan, on_delete=models.PROTECT, related_name="subscriptions"
    )
    # Copied from the plan at purchase time, so later price changes
    # never rewrite history.
    plan_name = models.CharField(max_length=100)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField()  # inclusive
    is_cancelled = models.BooleanField(default=False)
    # Copied from the plan at purchase, like plan_name and price.
    bonus_cp = models.PositiveIntegerField(default=0)
    loyalty_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    loyalty_cp_spent = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-start_date", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__gte=F("start_date")),
                name="subscription_end_not_before_start",
            ),
        ]

    def status_on(self, today):
        """Computed from dates, so it can never go stale at midnight."""
        if self.is_cancelled:
            return "cancelled"
        if today < self.start_date:
            return "upcoming"
        if today > self.end_date:
            return "expired"
        return "active"

    def __str__(self):
        return f"{self.member.full_name}: {self.plan_name} ({self.start_date} to {self.end_date})"