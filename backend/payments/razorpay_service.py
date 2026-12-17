"""Zero-dependency Razorpay client + atomic settlement service.

Uses only Python stdlib (`urllib.request`, `base64`, `hmac`, `hashlib`, `json`,
`datetime`) so no extra pip package is required.
"""

import base64
import datetime
import hashlib
import hmac
import json
import urllib.error
import urllib.request
from decimal import Decimal

from django.conf import settings
from django.db import models, transaction
from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from gyms.timeutils import gym_today

from .models import OnlinePaymentOrder, Payment
from members.models import Member


class RazorpayError(Exception):
    pass


def _auth_header():
    key_id = settings.RAZORPAY_KEY_ID
    key_secret = settings.RAZORPAY_KEY_SECRET
    if not key_id or not key_secret:
        raise ValidationError(
            "Online payments are not configured for this environment."
        )
    token = base64.b64encode(f"{key_id}:{key_secret}".encode()).decode()
    return {"Authorization": f"Basic {token}"}


def _post_json(url, data, headers=None):
    body = json.dumps(data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", **(headers or {})},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
            return json.loads(raw.decode("utf-8")) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        detail = raw.decode("utf-8", errors="replace") if raw else str(exc)
        raise RazorpayError(f"Razorpay API error (HTTP {exc.code}): {detail}")
    except Exception as exc:  # network / DNS / timeout
        raise RazorpayError(f"Razorpay API unreachable: {exc}")


def create_razorpay_order(amount_inr, receipt_ref, notes=None):
    """Create a Razorpay order and return the order dict."""
    amount_paise = int((Decimal(str(amount_inr)) * 100).quantize(Decimal("1")))
    payload = {
        "amount": amount_paise,
        "currency": "INR",
        "receipt": receipt_ref,
        "notes": notes or {},
    }
    return _post_json("https://api.razorpay.com/v1/orders", payload, headers=_auth_header())


def verify_razorpay_signature(order_id, payment_id, signature):
    """Return True if the Razorpay payment signature is valid."""
    key_secret = settings.RAZORPAY_KEY_SECRET
    if not key_secret:
        return False
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")


def verify_webhook_signature(raw_body_bytes, header_signature):
    """Return True if the Razorpay webhook signature is valid."""
    key_secret = settings.RAZORPAY_WEBHOOK_SECRET
    if not key_secret:
        return False
    expected = hmac.new(key_secret.encode("utf-8"), raw_body_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header_signature or "")


@transaction.atomic()
def settle_online_order(razorpay_order_id, razorpay_payment_id, razorpay_signature=""):
    """Idempotently settle an online Razorpay order.

    Creates the `Payment` (which auto-generates a GST `Receipt` and awards
    plan-bonus CP) exactly once, even if called repeatedly or via both
    `/verify/` and `/webhook/`.

    Returns (order, payment, created) where `created` is True when a new
    Payment was created and False when the order was already settled.
    """
    order = (
        OnlinePaymentOrder.objects.select_for_update()
        .select_related("member", "member__gym", "plan", "subscription", "initiated_by")
        .get(razorpay_order_id=razorpay_order_id)
    )

    # Idempotency: already settled -> return existing payment without duplicating.
    if order.status == OnlinePaymentOrder.Status.PAID and order.payment_id:
        return order, order.payment, False

    # Verify signature if provided.
    if razorpay_signature and not verify_razorpay_signature(
        razorpay_order_id, razorpay_payment_id, razorpay_signature
    ):
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("Invalid payment signature.")

    gym = order.member.gym
    today = gym_today(gym)

    subscription = order.subscription
    if (
        order.purpose == OnlinePaymentOrder.Purpose.RENEWAL
        and subscription is None
    ):
        # Renew a plan: create a new subscription extending after the active one.
        plan = order.plan
        if plan is None or plan.price <= 0:
            order.status = OnlinePaymentOrder.Status.FAILED
            order.save(update_fields=["status", "updated_at"])
            raise ValidationError("Invalid renewal plan.")
        latest_end = (
            order.member.subscriptions.filter(is_cancelled=False)
            .aggregate(max_end=models.Max("end_date"))["max_end"]
            or today
        )
        start_date = latest_end + datetime.timedelta(days=1)
        end_date = start_date + datetime.timedelta(days=plan.duration_days - 1)
        from memberships.models import MemberSubscription

        subscription = MemberSubscription.objects.create(
            gym=gym,
            member=order.member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            start_date=start_date,
            end_date=end_date,
            bonus_cp=plan.bonus_cp,
            created_by=order.initiated_by,
        )

    if subscription is None:
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("No subscription to settle against.")

    # Create the Payment (auto-generates receipt + CP bonus inside Payment.save()).
    payment = Payment.objects.create(
        gym=gym,
        member=order.member,
        subscription=subscription,
        amount=order.amount,
        method=Payment.Method.UPI,
        paid_on=today,
        reference=razorpay_payment_id,
        notes=f"Online UPI/Razorpay ({razorpay_order_id})",
        received_by=order.initiated_by,
    )

    order.status = OnlinePaymentOrder.Status.PAID
    order.razorpay_payment_id = razorpay_payment_id
    order.razorpay_signature = razorpay_signature
    order.payment = payment
    order.paid_at = timezone.now()
    order.save(
        update_fields=[
            "status",
            "razorpay_payment_id",
            "razorpay_signature",
            "payment",
            "paid_at",
            "updated_at",
        ]
    )

    return order, payment, True


@transaction.atomic()
def settle_slot_booking(razorpay_order_id, razorpay_payment_id, razorpay_signature=""):
    """Idempotently settle a slot booking Razorpay order.

    Creates the `Payment` + `SlotBooking` atomically with `select_for_update()`
    on both the order and the slot to prevent double-booking.

    Returns (order, payment, booking, created) where `created` is True when
    a new Payment/Booking was created and False when already settled.
    """
    from scheduling.models import SessionSlot, SlotBooking

    order = (
        OnlinePaymentOrder.objects.select_for_update()
        .select_related("member", "member__gym", "slot", "slot__gym", "initiated_by", "booking")
        .get(razorpay_order_id=razorpay_order_id)
    )

    # Idempotency: already settled -> return existing without duplicating.
    if order.status == OnlinePaymentOrder.Status.PAID and order.payment_id:
        return order, order.payment, order.booking, False

    # Verify signature if provided.
    if razorpay_signature and not verify_razorpay_signature(
        razorpay_order_id, razorpay_payment_id, razorpay_signature
    ):
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("Invalid payment signature.")

    slot = order.slot
    if not slot:
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("No slot linked to this order.")

    # Lock the slot to confirm capacity atomically.
    slot = SessionSlot.objects.select_for_update().get(pk=slot.pk)

    # Verify capacity still available.
    if slot.booked_count >= slot.capacity:
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("Slot is full.")

    # Verify no duplicate active booking for this user on this slot.
    existing_booking = SlotBooking.objects.filter(
        slot=slot,
        user=order.initiated_by,
        status__in=[SlotBooking.Status.CONFIRMED, SlotBooking.Status.WAITLISTED],
    ).first()
    if existing_booking:
        order.status = OnlinePaymentOrder.Status.FAILED
        order.save(update_fields=["status", "updated_at"])
        raise ValidationError("User already has an active booking on this slot.")

    member = Member.objects.filter(
        gym=slot.gym, user=order.initiated_by, is_active=True
    ).first()

    gym = slot.gym
    today = gym_today(gym)

    # Create the Payment (auto-generates receipt + CP bonus).
    payment = Payment.objects.create(
        gym=gym,
        member=member,  # may be None for walk-ins
        subscription=None,
        amount=order.amount,
        method=Payment.Method.UPI,
        paid_on=today,
        reference=razorpay_payment_id,
        notes=f"Slot booking {slot.title} ({razorpay_order_id})",
        received_by=order.initiated_by,
    )

    # Create the confirmed SlotBooking.
    booking = SlotBooking.objects.create(
        slot=slot,
        user=order.initiated_by,
        member=member,
        status=SlotBooking.Status.CONFIRMED,
    )

    # Atomically increment booked_count.
    SessionSlot.objects.filter(pk=slot.pk).update(booked_count=F("booked_count") + 1)

    order.status = OnlinePaymentOrder.Status.PAID
    order.razorpay_payment_id = razorpay_payment_id
    order.razorpay_signature = razorpay_signature
    order.payment = payment
    order.booking = booking
    order.paid_at = timezone.now()
    order.save(
        update_fields=[
            "status",
            "razorpay_payment_id",
            "razorpay_signature",
            "payment",
            "booking",
            "paid_at",
            "updated_at",
        ]
    )

    return order, payment, booking, True
