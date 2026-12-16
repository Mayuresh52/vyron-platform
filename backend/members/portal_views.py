from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from attendance.models import Attendance
from memberships.models import MemberSubscription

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


member_portal_summary = MemberPortalSummaryView.as_view()