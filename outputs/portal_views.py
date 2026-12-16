from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from attendance.models import Attendance
from memberships.models import MemberSubscription

from .models import Member
from .serializers import MemberProfileSerializer


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def member_portal_summary(request):
    """
    GET /api/members/portal-summary/

    Returns the authenticated user's linked Member profiles across all organizations,
    active membership plans, recent attendance count, and CP loyalty balance.
    """
    # Get all active member profiles linked to the authenticated user
    members = Member.objects.filter(
        user=request.user,
        is_active=True
    ).select_related(
        "gym", "gym__organization"
    ).order_by("-created_at")

    if not members.exists():
        return Response({
            "profiles": [],
            "active_memberships": [],
            "recent_attendance_count": 0,
            "total_cp_balance": 0,
        })

    # Serialize member profiles
    profiles_data = MemberProfileSerializer(members, many=True, context={"request": request}).data

    # Get active membership subscriptions across all member profiles
    member_ids = members.values_list("id", flat=True)
    today = timezone.now().date()

    active_subscriptions = MemberSubscription.objects.filter(
        member_id__in=member_ids,
        is_cancelled=False,
        start_date__lte=today,
        end_date__gte=today
    ).select_related("member", "member__gym", "plan").order_by("-start_date")

    active_memberships = []
    for sub in active_subscriptions:
        active_memberships.append({
            "member_id": sub.member_id,
            "member_name": sub.member.full_name,
            "gym_name": sub.member.gym.name,
            "organization_name": sub.member.gym.organization.name if sub.member.gym.organization else None,
            "plan_name": sub.plan_name,
            "start_date": sub.start_date.isoformat(),
            "end_date": sub.end_date.isoformat(),
            "days_left": (sub.end_date - today).days,
        })

    # Get recent attendance count (last 30 days) across all member profiles
    thirty_days_ago = today - timezone.timedelta(days=30)
    recent_attendance_count = Attendance.objects.filter(
        member_id__in=member_ids,
        date__gte=thirty_days_ago,
        date__lte=today
    ).count()

    # Calculate total CP balance across all member profiles
    total_cp_balance = sum(m.cp_balance for m in members)

    return Response({
        "profiles": profiles_data,
        "active_memberships": active_memberships,
        "recent_attendance_count": recent_attendance_count,
        "total_cp_balance": total_cp_balance,
    })