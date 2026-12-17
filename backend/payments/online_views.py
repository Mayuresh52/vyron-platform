"""Online Razorpay payment endpoints for members."""

import json
import logging
from decimal import Decimal

from django.db import models
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from django.conf import settings

from memberships.models import MemberSubscription, MembershipPlan
from members.models import Member
from scheduling.models import SessionSlot, SlotBooking

from .models import OnlinePaymentOrder
from .razorpay_service import (
    create_razorpay_order,
    settle_online_order,
    settle_slot_booking,
    verify_webhook_signature,
    verify_razorpay_signature,
)
from .receipts import receipt_details, ensure_receipt

logger = logging.getLogger(__name__)


class OnlinePaymentOptionsView(APIView):
    """GET /api/payments/online/options/ — Available payment options for portal."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        members = Member.objects.filter(user=request.user, is_active=True).select_related(
            "gym", "gym__organization"
        )

        options = {"online_payments_enabled": bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET), "gyms": []}

        for m in members:
            # Pending dues
            active_subs = MemberSubscription.objects.filter(
                member=m, is_cancelled=False, end_date__gte=timezone.now().date()
            ).select_related("plan")

            dues = []
            for sub in active_subs:
                paid = sub.payments.filter(is_void=False).aggregate(
                    total=models.Sum("amount")
                )["total"] or 0
                balance = Decimal(str(sub.price)) - Decimal(str(paid))
                if balance > 0:
                    dues.append(
                        {
                            "subscription_id": sub.id,
                            "plan_name": sub.plan_name,
                            "balance_due": str(balance),
                        }
                    )

            # Renewal plans (active plans available for purchase)
            renewal_plans = MembershipPlan.objects.filter(gym=m.gym, is_active=True).values(
                "id", "name", "price", "duration_days", "bonus_cp"
            )

            options["gyms"].append(
                {
                    "member_id": m.id,
                    "gym_name": m.gym.name,
                    "organization_name": m.gym.organization.name if m.gym.organization else None,
                    "dues": dues,
                    "renewal_plans": list(renewal_plans),
                }
            )

        return Response(options)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_online_order(request):
    """POST /api/payments/online/create-order/

    Input: {member_id, purpose: "dues"|"renewal", subscription_id?, plan_id?}
    Returns: {order_id, amount_paise, amount, currency, key_id, gym_name, member_name, member_email, member_phone}
    """
    member_id = request.data.get("member_id")
    purpose = request.data.get("purpose")
    subscription_id = request.data.get("subscription_id")
    plan_id = request.data.get("plan_id")

    if not member_id or purpose not in ("dues", "renewal"):
        raise ValidationError({"detail": "member_id and purpose (dues|renewal) are required."})

    # Security: member must belong to request.user and be active
    try:
        member = Member.objects.get(id=member_id, user=request.user, is_active=True)
    except Member.DoesNotExist:
        raise PermissionDenied("Member not found or access denied.")

    gym = member.gym
    today = timezone.now().date()

    # Server-side amount calculation — NEVER trust client amounts
    if purpose == "dues":
        if not subscription_id:
            raise ValidationError({"subscription_id": "Required for dues payment."})
        try:
            subscription = MemberSubscription.objects.get(
                id=subscription_id, member=member, is_cancelled=False
            )
        except MemberSubscription.DoesNotExist:
            raise ValidationError({"subscription_id": "Invalid subscription."})

        paid = subscription.payments.filter(is_void=False).aggregate(
            total=models.Sum("amount")
        )["total"] or Decimal("0.00")
        balance_due = Decimal(str(subscription.price)) - paid
        if balance_due <= 0:
            raise ValidationError({"amount": "No dues pending on this subscription."})

        amount = balance_due
        plan = None

    else:  # renewal
        if not plan_id:
            raise ValidationError({"plan_id": "Required for plan renewal."})
        try:
            plan = MembershipPlan.objects.get(id=plan_id, gym=gym, is_active=True)
        except MembershipPlan.DoesNotExist:
            raise ValidationError({"plan_id": "Invalid plan."})

        if plan.price <= 0:
            raise ValidationError({"amount": "Plan price must be positive."})

        amount = plan.price
        subscription = None

    # Create Razorpay order
    receipt_ref = f"m{member.id}-{purpose}-{int(timezone.now().timestamp())}"
    rp_order = create_razorpay_order(amount, receipt_ref, notes={"member_id": str(member.id), "purpose": purpose})

    razorpay_order_id = rp_order["id"]
    amount_paise = rp_order["amount"]

    # Create local OnlinePaymentOrder
    order = OnlinePaymentOrder.objects.create(
        gym=gym,
        member=member,
        subscription=subscription,
        plan=plan,
        purpose=purpose,
        amount=amount,
        currency="INR",
        razorpay_order_id=razorpay_order_id,
        status=OnlinePaymentOrder.Status.CREATED,
        initiated_by=request.user,
    )

    return Response(
        {
            "order_id": razorpay_order_id,
            "amount_paise": amount_paise,
            "amount": str(amount),
            "currency": "INR",
            "key_id": settings.RAZORPAY_KEY_ID,
            "gym_name": gym.name,
            "member_name": member.full_name,
            "member_email": member.email,
            "member_phone": member.phone,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_online_payment(request):
    """POST /api/payments/online/verify/

    Input: {razorpay_order_id, razorpay_payment_id, razorpay_signature}
    Returns: {receipt: {...}, cp_balance: int}
    """
    razorpay_order_id = request.data.get("razorpay_order_id")
    razorpay_payment_id = request.data.get("razorpay_payment_id")
    razorpay_signature = request.data.get("razorpay_signature")

    if not all([razorpay_order_id, razorpay_payment_id, razorpay_signature]):
        raise ValidationError("razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.")

    # Verify order belongs to request.user
    try:
        order = OnlinePaymentOrder.objects.select_related("member").get(razorpay_order_id=razorpay_order_id)
    except OnlinePaymentOrder.DoesNotExist:
        raise ValidationError("Order not found.")

    if order.member.user_id != request.user.id:
        raise PermissionDenied("You cannot verify this payment.")

    # Verify HMAC signature
    if not verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
        raise ValidationError("Invalid payment signature.")

    # Settle atomically (idempotent)
    order, payment, created = settle_online_order(razorpay_order_id, razorpay_payment_id, razorpay_signature)

    payment.member.refresh_from_db()
    receipt = ensure_receipt(payment)
    details = receipt_details(receipt)

    return Response(
        {
            "receipt": details,
            "cp_balance": payment.member.cp_balance,
            "created": created,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_slot_order(request):
    """POST /api/payments/online/slot-order/

    Input: {slot_id: int}
    Returns: {order_id, amount_paise, amount, currency, key_id, gym_name, slot_title, member_name, member_email, member_phone}
    """
    slot_id = request.data.get("slot_id")
    if not slot_id:
        raise ValidationError({"slot_id": "Required."})

    try:
        slot = SessionSlot.objects.select_related("gym", "gym__organization").get(
            pk=slot_id, is_active=True
        )
    except SessionSlot.DoesNotExist:
        raise ValidationError({"slot_id": "Slot not found or not active."})

    if slot.start_time <= timezone.now():
        raise ValidationError({"slot_id": "Cannot book a past session."})

    # Check if user already has an active booking on this slot
    existing = SlotBooking.objects.filter(
        slot=slot,
        user=request.user,
        status__in=[SlotBooking.Status.CONFIRMED, SlotBooking.Status.WAITLISTED],
    ).first()
    if existing:
        raise ValidationError({"slot_id": "You already have an active booking for this slot."})

    # Check capacity
    if slot.booked_count >= slot.capacity:
        raise ValidationError({"slot_id": "Slot is full."})

    # Determine payable amount
    member = Member.objects.filter(gym=slot.gym, user=request.user, is_active=True).first()
    if member and slot.free_for_members and member.subscriptions.filter(
        is_cancelled=False, end_date__gte=timezone.now().date()
    ).exists():
        # Active member with free_for_members = True
        amount = Decimal("0.00")
    else:
        amount = slot.price

    if amount <= 0:
        raise ValidationError({"amount": "This slot is free for you. Book directly without payment."})

    # Create Razorpay order
    receipt_ref = f"slot{slot.id}-u{request.user.id}-{int(timezone.now().timestamp())}"
    rp_order = create_razorpay_order(amount, receipt_ref, notes={"slot_id": str(slot.id), "purpose": "slot_booking"})

    razorpay_order_id = rp_order["id"]
    amount_paise = rp_order["amount"]

    # Create local OnlinePaymentOrder
    order = OnlinePaymentOrder.objects.create(
        gym=slot.gym,
        member=member if member else None,  # may be None for walk-ins
        subscription=None,
        plan=None,
        slot=slot,
        purpose=OnlinePaymentOrder.Purpose.SLOT_BOOKING,
        amount=amount,
        currency="INR",
        razorpay_order_id=razorpay_order_id,
        status=OnlinePaymentOrder.Status.CREATED,
        initiated_by=request.user,
    )

    return Response(
        {
            "order_id": razorpay_order_id,
            "amount_paise": amount_paise,
            "amount": str(amount),
            "currency": "INR",
            "key_id": settings.RAZORPAY_KEY_ID,
            "gym_name": slot.gym.name,
            "slot_title": slot.title,
            "member_name": request.user.full_name or request.user.email,
            "member_email": request.user.email,
            "member_phone": member.phone if member else "",
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_slot_payment(request):
    """POST /api/payments/online/slot-verify/

    Input: {razorpay_order_id, razorpay_payment_id, razorpay_signature}
    Returns: {booking, receipt, created}
    """
    razorpay_order_id = request.data.get("razorpay_order_id")
    razorpay_payment_id = request.data.get("razorpay_payment_id")
    razorpay_signature = request.data.get("razorpay_signature")

    if not all([razorpay_order_id, razorpay_payment_id, razorpay_signature]):
        raise ValidationError("razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.")

    try:
        order = OnlinePaymentOrder.objects.select_related("slot", "slot__gym", "initiated_by").get(
            razorpay_order_id=razorpay_order_id
        )
    except OnlinePaymentOrder.DoesNotExist:
        raise ValidationError("Order not found.")

    if order.initiated_by_id != request.user.id:
        raise PermissionDenied("You cannot verify this payment.")

    # Verify HMAC signature
    if not verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
        raise ValidationError("Invalid payment signature.")

    # Settle atomically (idempotent)
    order, payment, booking, created = settle_slot_booking(razorpay_order_id, razorpay_payment_id, razorpay_signature)

    receipt = ensure_receipt(payment)
    details = receipt_details(receipt)

    return Response(
        {
            "booking": {
                "id": booking.id,
                "status": booking.status,
                "booked_at": booking.booked_at.isoformat(),
                "slot_id": booking.slot_id,
                "slot_title": booking.slot.title,
            },
            "receipt": details,
            "created": created,
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@csrf_exempt
def razorpay_webhook(request):
    """POST /api/payments/online/webhook/ — Razorpay webhook (payment.captured).

    CSRF-exempt; validates HMAC signature via X-Razorpay-Signature header.
    """
    # Verify webhook signature
    header_signature = request.META.get("HTTP_X_RAZORPAY_SIGNATURE")
    if not header_signature or not verify_webhook_signature(request.body, header_signature):
        return Response(status=status.HTTP_400_BAD_REQUEST)

    try:
        payload = json.loads(request.body)
    except json.JSONDecodeError:
        return Response(status=status.HTTP_400_BAD_REQUEST)

    event = payload.get("event")
    if event != "payment.captured":
        return Response(status=status.HTTP_200_OK)

    payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
    razorpay_order_id = payment_entity.get("order_id")
    razorpay_payment_id = payment_entity.get("id")

    if not razorpay_order_id or not razorpay_payment_id:
        return Response(status=status.HTTP_400_BAD_REQUEST)

    try:
        order = OnlinePaymentOrder.objects.get(razorpay_order_id=razorpay_order_id)
    except OnlinePaymentOrder.DoesNotExist:
        # Order not ours — ignore gracefully
        return Response(status=status.HTTP_200_OK)

    if order.purpose == OnlinePaymentOrder.Purpose.SLOT_BOOKING:
        try:
            order, payment, booking, created = settle_slot_booking(
                razorpay_order_id, razorpay_payment_id
            )
        except Exception as exc:
            logger.exception("Webhook slot booking settlement failed: %s", exc)
            return Response(status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    else:
        try:
            order, payment, created = settle_online_order(razorpay_order_id, razorpay_payment_id)
        except Exception as exc:
            logger.exception("Webhook settlement failed: %s", exc)
            return Response(status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return Response(status=status.HTTP_200_OK)
