from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from attendance.models import Attendance
from memberships.models import MemberSubscription
from payments.models import Payment
from payments.receipts import receipt_details, ensure_receipt
from workouts.models import MemberWorkoutPlan

from .models import Member


class MemberPortalSummaryView(APIView):
    """
    GET /api/members/portal-summary/

    Returns the authenticated user's linked Member profiles across all organizations,
    active membership plans, recent attendance count, and CP loyalty balance.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        members = (
            Member.objects.filter(user=request.user, is_active=True)
            .select_related("gym", "gym__organization")
            .order_by("-created_at")
        )

        if not members.exists():
            return Response(
                {
                    "profiles": [],
                    "active_memberships": [],
                    "recent_attendance_count": 0,
                    "total_cp_balance": 0,
                }
            )

        profiles_data = [
            {
                "id": m.id,
                "full_name": m.full_name,
                "phone": m.phone,
                "email": m.email,
                "gym_id": m.gym_id,
                "gym_name": m.gym.name,
                "organization_name": (
                    m.gym.organization.name if m.gym.organization else None
                ),
                "cp_balance": m.cp_balance,
                "is_active": m.is_active,
                "qr_token": m.qr_token,
                "public_token": m.public_token,
            }
            for m in members
        ]

        member_ids = [m.id for m in members]
        today = timezone.now().date()

        active_subscriptions = (
            MemberSubscription.objects.filter(
                member_id__in=member_ids,
                is_cancelled=False,
                start_date__lte=today,
                end_date__gte=today,
            )
            .select_related("member", "member__gym", "member__gym__organization", "plan")
            .order_by("-start_date")
        )

        active_memberships = [
            {
                "member_id": sub.member_id,
                "member_name": sub.member.full_name,
                "gym_name": sub.member.gym.name,
                "organization_name": (
                    sub.member.gym.organization.name
                    if sub.member.gym.organization
                    else None
                ),
                "plan_name": sub.plan_name,
                "start_date": sub.start_date.isoformat(),
                "end_date": sub.end_date.isoformat(),
                "days_left": (sub.end_date - today).days,
            }
            for sub in active_subscriptions
        ]

        thirty_days_ago = today - timezone.timedelta(days=30)
        recent_attendance_count = Attendance.objects.filter(
            member_id__in=member_ids,
            date__gte=thirty_days_ago,
            date__lte=today,
        ).count()

        total_cp_balance = sum(m.cp_balance for m in members)

        return Response(
            {
                "profiles": profiles_data,
                "active_memberships": active_memberships,
                "recent_attendance_count": recent_attendance_count,
                "total_cp_balance": total_cp_balance,
            }
        )


class MemberPortalPassesView(APIView):
    """
    GET /api/members/portal/passes/

    Returns QR pass wallet data for all active claimed member profiles of the user.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        members = (
            Member.objects.filter(user=request.user, is_active=True)
            .select_related("gym", "gym__organization")
            .order_by("-created_at")
        )

        if not members.exists():
            return Response({"passes": []})

        passes = []
        for m in members:
            # Get active subscription for this member
            sub = (
                MemberSubscription.objects.filter(
                    gym=m.gym, member=m, is_cancelled=False
                )
                .order_by("-end_date")
                .first()
            )

            plan = None
            if sub:
                today = timezone.now().date()
                if sub.start_date <= today <= sub.end_date:
                    state = "active"
                elif sub.start_date > today:
                    state = "upcoming"
                else:
                    state = "expired"
                plan = {
                    "name": sub.plan_name,
                    "start_date": sub.start_date.isoformat(),
                    "end_date": sub.end_date.isoformat(),
                    "days_left": (sub.end_date - today).days,
                    "status": state,
                }

            # Generate public pass URL if token exists
            pass_url = None
            if m.public_token:
                pass_url = f"/m/{m.public_token}"

            passes.append(
                {
                    "member_id": m.id,
                    "full_name": m.full_name,
                    "phone": m.phone,
                    "email": m.email,
                    "gym_name": m.gym.name,
                    "organization_name": (
                        m.gym.organization.name if m.gym.organization else None
                    ),
                    "qr_token": m.qr_token,
                    "public_token": m.public_token,
                    "pass_url": pass_url,
                    "cp_balance": m.cp_balance,
                    "is_active": m.is_active,
                    "plan": plan,
                }
            )

        return Response({"passes": passes})


class MemberPortalWorkoutsView(APIView):
    """
    GET /api/members/portal/workouts/

    Returns all active/assigned workout plans for the user's claimed member profiles.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        members = Member.objects.filter(user=request.user, is_active=True).values_list(
            "id", flat=True
        )

        if not members:
            return Response({"workouts": []})

        workout_plans = (
            MemberWorkoutPlan.objects.filter(member_id__in=members, is_active=True)
            .select_related("member", "member__gym", "member__gym__organization", "assigned_by")
            .order_by("-assigned_at")
        )

        workouts = []
        for wp in workout_plans:
            # Get trainer name
            trainer_name = None
            if wp.assigned_by:
                trainer_name = (getattr(wp.assigned_by, "full_name", "") or "") or wp.assigned_by.email

            workouts.append(
                {
                    "id": wp.id,
                    "member_id": wp.member_id,
                    "member_name": wp.member.full_name,
                    "gym_name": wp.member.gym.name,
                    "organization_name": (
                        wp.member.gym.organization.name
                        if wp.member.gym.organization
                        else None
                    ),
                    "name": wp.name,
                    "goal": wp.goal,
                    "notes": wp.notes,
                    "trainer_name": trainer_name,
                    "start_date": wp.start_date.isoformat(),
                    "assigned_at": wp.assigned_at.isoformat(),
                    "ended_at": wp.ended_at.isoformat() if wp.ended_at else None,
                    "is_active": wp.is_active,
                    "items": wp.items,  # JSON array of exercises
                }
            )

        return Response({"workouts": workouts})


class MemberPortalReceiptsView(APIView):
    """
    GET /api/members/portal/receipts/

    Returns payment history and GST receipt details for all claimed member profiles.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        members = Member.objects.filter(user=request.user, is_active=True).values_list(
            "id", flat=True
        )

        if not members:
            return Response({"receipts": []})

        payments = (
            Payment.objects.filter(member_id__in=members, is_void=False)
            .select_related("member", "member__gym", "member__gym__organization", "receipt")
            .order_by("-paid_on", "-id")
        )

        receipts = []
        for payment in payments:
            receipt = ensure_receipt(payment)
            details = receipt_details(receipt)
            # Add member-specific context
            details["member_id"] = payment.member_id
            details["member_name"] = payment.member.full_name
            details["gym_name"] = payment.member.gym.name
            details["organization_name"] = (
                payment.member.gym.organization.name
                if payment.member.gym.organization
                else None
            )
            receipts.append(details)

        return Response({"receipts": receipts})


member_portal_summary = MemberPortalSummaryView.as_view()
member_portal_passes = MemberPortalPassesView.as_view()
member_portal_workouts = MemberPortalWorkoutsView.as_view()
member_portal_receipts = MemberPortalReceiptsView.as_view()
