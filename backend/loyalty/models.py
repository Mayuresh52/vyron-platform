from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q

from gyms.tenancy import TenantOwnedModel


class LoyaltyConfig(TenantOwnedModel):
    """CP settings for one gym (exactly one row per gym)."""

    is_enabled = models.BooleanField(default=True)
    base_cp_per_checkin = models.PositiveIntegerField(default=10)

    # Festival / promo boost
    promo_is_active = models.BooleanField(default=False)
    promo_title = models.CharField(max_length=60, blank=True)
    promo_cp_per_checkin = models.PositiveIntegerField(null=True, blank=True)
    promo_start_date = models.DateField(null=True, blank=True)
    promo_end_date = models.DateField(null=True, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["gym"], name="one_loyalty_config_per_gym"),
            models.CheckConstraint(
                condition=Q(promo_start_date__isnull=True)
                | Q(promo_end_date__isnull=True)
                | Q(promo_end_date__gte=F("promo_start_date")),
                name="loyalty_promo_dates_in_order",
            ),
        ]

    def effective_checkin_cp(self, on_date):
        """(cp, promo_title_or_None) for a check-in on this gym-local date."""
        promo_on = (
            self.promo_is_active
            and self.promo_cp_per_checkin is not None
            and (self.promo_start_date is None or on_date >= self.promo_start_date)
            and (self.promo_end_date is None or on_date <= self.promo_end_date)
        )
        if promo_on:
            return self.promo_cp_per_checkin, (self.promo_title or "Special offer")
        return self.base_cp_per_checkin, None


class RewardTier(TenantOwnedModel):
    """A coupon rule: spend X CP, get Y% off a renewal."""

    class RewardType(models.TextChoices):
        MEMBERSHIP_DISCOUNT = "membership_discount", "Membership discount"
        # STORE_ITEM will be added when the gym store exists.

    name = models.CharField(max_length=100)
    reward_type = models.CharField(
        max_length=30, choices=RewardType.choices, default=RewardType.MEMBERSHIP_DISCOUNT
    )
    cp_required = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    max_discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    # Empty = valid on every plan.
    applicable_plans = models.ManyToManyField(
        "memberships.MembershipPlan", blank=True, related_name="reward_tiers"
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["cp_required", "id"]

    def __str__(self):
        return f"{self.name} ({self.cp_required} CP)"


class PointTransaction(TenantOwnedModel):
    """The CP ledger. Rows are only ever added, never edited or deleted."""

    class SourceType(models.TextChoices):
        CHECKIN = "checkin", "Check-in"
        PLAN_BONUS = "plan_bonus", "Plan bonus"
        RENEWAL_REDEMPTION = "renewal_redemption", "Renewal coupon"
        MANUAL_ADJUSTMENT = "manual_adjustment", "Manual adjustment"
        STORE_PURCHASE = "store_purchase", "Store purchase"

    member = models.ForeignKey(
        "members.Member", on_delete=models.PROTECT, related_name="point_transactions"
    )
    cp_amount = models.IntegerField()  # positive = earned, negative = spent
    source_type = models.CharField(max_length=30, choices=SourceType.choices)
    # e.g. "att-15" or "sub-8". With source_type it can only be used once per gym,
    # so the same check-in or subscription can never pay out twice.
    reference_id = models.CharField(max_length=60)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["gym", "source_type", "reference_id"],
                name="unique_point_reference_per_gym",
            ),
        ]
        indexes = [models.Index(fields=["gym", "source_type"])]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("CP ledger rows cannot be edited. Add a new row instead.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("CP ledger rows cannot be deleted.")

    def __str__(self):
        return f"{self.cp_amount:+d} CP for {self.member_id} ({self.source_type})"