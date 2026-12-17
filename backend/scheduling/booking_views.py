from decimal import Decimal

from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from members.models import Member
from payments.models import OnlinePaymentOrder

from .models import SessionSlot, SlotBooking
from .serializers import SlotBookingSerializer


class SlotBookingView(APIView):
    """POST /api/scheduling/slots/<int:slot_id>/book/

    Free slots (price=0 or free_for_members with active membership) book instantly.
    Paid slots require a prior successful Razorpay payment (via /api/payments/online/slot-verify/).
    Full slots join the waitlist without payment.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, slot_id):
        with transaction.atomic():
            slot = get_object_or_404(
                SessionSlot.objects.select_for_update().select_related(
                    "gym", "gym__organization"
                ),
                pk=slot_id,
                is_active=True,
            )

            if slot.start_time <= timezone.now():
                return Response(
                    {"detail": "Cannot book a past session."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            existing = SlotBooking.objects.filter(
                slot=slot,
                user=request.user,
                status__in=[
                    SlotBooking.Status.CONFIRMED,
                    SlotBooking.Status.WAITLISTED,
                ],
            ).first()
            if existing:
                return Response(
                    {"detail": "You already have an active booking for this slot."},
                    status=status.HTTP_409_CONFLICT,
                )

            member = Member.objects.filter(
                gym=slot.gym,
                user=request.user,
                is_active=True,
            ).first()

            # Check if this is a paid slot
            if member and slot.free_for_members and member.subscriptions.filter(
                is_cancelled=False, end_date__gte=timezone.now().date()
            ).exists():
                # Active member with free_for_members = True
                payable = Decimal("0.00")
            else:
                payable = slot.price

            is_full = slot.booked_count >= slot.capacity

            if payable > 0 and not is_full:
                # Check for a verified online payment order for this slot + user
                paid_order = OnlinePaymentOrder.objects.filter(
                    slot=slot,
                    initiated_by=request.user,
                    status=OnlinePaymentOrder.Status.PAID,
                ).first()
                if not paid_order:
                    return Response(
                        {
                            "detail": "Payment required to book this slot.",
                            "payable_amount": str(payable),
                            "requires_payment": True,
                            "slot_price": str(slot.price),
                        },
                        status=status.HTTP_402_PAYMENT_REQUIRED,
                    )

            if not is_full:
                booking = SlotBooking.objects.create(
                    slot=slot,
                    user=request.user,
                    member=member,
                    status=SlotBooking.Status.CONFIRMED,
                )
                SessionSlot.objects.filter(pk=slot.pk).update(
                    booked_count=F("booked_count") + 1
                )
                payload = SlotBookingSerializer(booking).data
                return Response(payload, status=status.HTTP_201_CREATED)

            booking = SlotBooking.objects.create(
                slot=slot,
                user=request.user,
                member=member,
                status=SlotBooking.Status.WAITLISTED,
            )
            waitlist_position = SlotBooking.objects.filter(
                slot=slot,
                status=SlotBooking.Status.WAITLISTED,
                id__lte=booking.id,
            ).count()
            payload = SlotBookingSerializer(booking).data
            payload["waitlist_position"] = waitlist_position
            return Response(payload, status=status.HTTP_201_CREATED)


class SlotBookingCancelView(APIView):
    """POST /api/scheduling/bookings/<int:booking_id>/cancel/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        with transaction.atomic():
            booking = get_object_or_404(
                SlotBooking.objects.select_for_update().select_related(
                    "slot", "slot__gym", "slot__gym__organization"
                ),
                pk=booking_id,
                user=request.user,
                status__in=[
                    SlotBooking.Status.CONFIRMED,
                    SlotBooking.Status.WAITLISTED,
                ],
            )
            slot = SessionSlot.objects.select_for_update().get(pk=booking.slot_id)

            if slot.start_time <= timezone.now():
                return Response(
                    {"detail": "Cannot cancel a session that has already started."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            was_confirmed = booking.status == SlotBooking.Status.CONFIRMED
            booking.status = SlotBooking.Status.CANCELLED
            booking.cancelled_at = timezone.now()
            booking.save(update_fields=["status", "cancelled_at"])

            if was_confirmed:
                next_waitlisted = (
                    SlotBooking.objects.select_for_update()
                    .filter(
                        slot=slot,
                        status=SlotBooking.Status.WAITLISTED,
                    )
                    .order_by("booked_at", "id")
                    .first()
                )
                if next_waitlisted:
                    next_waitlisted.status = SlotBooking.Status.CONFIRMED
                    next_waitlisted.save(update_fields=["status"])
                else:
                    slot.booked_count = max(0, slot.booked_count - 1)
                    slot.save(update_fields=["booked_count"])

            return Response(
                SlotBookingSerializer(booking).data,
                status=status.HTTP_200_OK,
            )


class MyBookingsView(APIView):
    """GET /api/scheduling/my-bookings/"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        bookings = (
            SlotBooking.objects.filter(user=request.user)
            .select_related("slot", "slot__gym", "slot__gym__organization")
            .order_by("-slot__start_time")
        )
        return Response(
            SlotBookingSerializer(bookings, many=True).data,
            status=status.HTTP_200_OK,
        )
