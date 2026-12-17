import secrets
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models, transaction
from django.db.models import Q

from gyms.tenancy import TenantOwnedModel


class Payment(TenantOwnedModel):
    """Money received from a member. Append-only: voided, never edited or deleted."""

    class Method(models.TextChoices):
        CASH = "cash", "Cash"
        UPI = "upi", "UPI"
        BANK_TRANSFER = "bank_transfer", "Bank transfer"

    member = models.ForeignKey(
        "members.Member", null=True, blank=True,
        on_delete=models.PROTECT, related_name="payments"
    )
    subscription = models.ForeignKey(
        "memberships.MemberSubscription",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    method = models.CharField(max_length=20, choices=Method.choices)
    paid_on = models.DateField()  # the gym-local calendar date of the payment
    reference = models.CharField(max_length=100, blank=True)  # UPI / bank txn ID
    notes = models.CharField(max_length=255, blank=True)

    received_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    # Voiding keeps the row for the audit trail.
    is_void = models.BooleanField(default=False)
    void_reason = models.CharField(max_length=255, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-paid_on", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="payment_amount_positive"
            ),
        ]
        indexes = [
            # Revenue reports will filter by gym and date range.
            models.Index(fields=["gym", "paid_on"]),
        ]

    @property
    def payer_name(self):
        if self.member:
            return self.member.full_name
        if self.received_by:
            return self.received_by.full_name or self.received_by.email
        return "Walk-in"

    def __str__(self):
        return f"{self.amount} from {self.payer_name} on {self.paid_on}"

    def save(self, *args, **kwargs):
        creating = self._state.adding
        with transaction.atomic():
            super().save(*args, **kwargs)
            if creating:
                from .emails import email_new_receipt
                from .receipts import ensure_receipt

                receipt = ensure_receipt(self)
                transaction.on_commit(lambda: email_new_receipt(receipt.pk))

            # CP: give the plan bonus when the dues reach zero, take it back on a void.
            if self.subscription_id:
                from loyalty.services import (
                    credit_plan_bonus_if_paid,
                    reverse_plan_bonus_if_unpaid,
                )

                if creating and not self.is_void:
                    credit_plan_bonus_if_paid(self.subscription)
                elif self.is_void:
                    reverse_plan_bonus_if_unpaid(self.subscription)


class OnlinePaymentOrder(TenantOwnedModel):
    """A Razorpay order initiated for an online UPI / card / net-banking payment."""

    class Purpose(models.TextChoices):
        DUES = "dues", "Subscription Dues"
        RENEWAL = "renewal", "Plan Renewal"
        SLOT_BOOKING = "slot_booking", "Slot Booking"

    class Status(models.TextChoices):
        CREATED = "created", "Created"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"

    member = models.ForeignKey(
        "members.Member",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_orders",
    )
    subscription = models.ForeignKey(
        "memberships.MemberSubscription",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_orders",
    )
    plan = models.ForeignKey(
        "memberships.MembershipPlan",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_orders",
    )
    slot = models.ForeignKey(
        "scheduling.SessionSlot",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_orders",
    )
    booking = models.ForeignKey(
        "scheduling.SlotBooking",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_orders",
    )
    purpose = models.CharField(max_length=20, choices=Purpose.choices)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=10, default="INR")
    razorpay_order_id = models.CharField(max_length=100, unique=True, db_index=True)
    razorpay_payment_id = models.CharField(max_length=100, blank=True, db_index=True)
    razorpay_signature = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.CREATED)
    payment = models.OneToOneField(
        "payments.Payment",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="online_order",
    )
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["gym", "status"]),
            models.Index(fields=["member", "status"]),
        ]

    def __str__(self):
        return f"{self.razorpay_order_id} — {self.amount} ({self.status})"


def new_receipt_token():
    return secrets.token_urlsafe(24)


class Receipt(TenantOwnedModel):
    """Proof of one payment. Created automatically; the token is a private share link."""

    payment = models.OneToOneField(
        Payment, on_delete=models.PROTECT, related_name="receipt"
    )
    number = models.PositiveIntegerField()  # 1, 2, 3 ... counted per gym
    token = models.CharField(
        max_length=40, unique=True, default=new_receipt_token, editable=False
    )
    emailed_at = models.DateTimeField(null=True, blank=True)  # when last emailed
    # Copied from the gym when the receipt is made, so old receipts never change.
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    gst_number = models.CharField(max_length=15, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-number"]
        constraints = [
            models.UniqueConstraint(
                fields=["gym", "number"], name="unique_receipt_number_per_gym"
            ),
        ]

    @property
    def code(self):
        return f"RC-{self.number:04d}"

