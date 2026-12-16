from django.db.models import Sum
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess
from members.models import Member
from memberships.models import MemberSubscription

from .models import PointTransaction, RewardTier
from .ranks import EARN_SOURCES, ladder, rank_info

Role = GymMembership.Role
GROUPS = ("issued", "redeemed", "near", "leaderboard")
LIMIT = 200
BOARD_SIZE = 25


def earned_by_member(gym):
    """{member_id: total CP earned}, this gym only, members with more than 0."""
    rows = (
        PointTransaction.objects.filter(gym=gym, source_type__in=EARN_SOURCES)
        .order_by()
        .values("member_id")
        .annotate(earned=Sum("cp_amount"))
        .filter(earned__gt=0)
    )
    return {r["member_id"]: r["earned"] for r in rows}


class LoyaltyListView(APIView):
    """The members behind each Rewards card, and the leaderboard. Owner only."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER,)

    def get(self, request):
        gym = request.gym
        group = request.query_params.get("group")
        if group not in GROUPS:
            raise ValidationError({"group": f"Use one of: {', '.join(GROUPS)}."})

        extra = {}
        if group in ("issued", "leaderboard"):
            earned = earned_by_member(gym)
            members = Member.objects.filter(gym=gym, id__in=list(earned.keys()))
            if group == "leaderboard":
                members = members.filter(is_active=True)
            rows = []
            for m in members:
                rows.append(
                    {
                        "member": m.id,
                        "full_name": m.full_name,
                        "phone": m.phone,
                        "is_active": m.is_active,
                        "earned": earned[m.id],
                        "cp_balance": m.cp_balance,
                        "rank": rank_info(earned[m.id])[0],
                    }
                )
            rows.sort(key=lambda r: (-r["earned"], r["full_name"].lower()))
            count = len(rows)
            rows = rows[: BOARD_SIZE if group == "leaderboard" else LIMIT]
            if group == "leaderboard":
                extra["ladder"] = ladder()

        elif group == "redeemed":
            subs = MemberSubscription.objects.filter(
                gym=gym, loyalty_cp_spent__gt=0, is_cancelled=False
            )
            count = subs.count()
            rows = [
                {
                    "member": s.member_id,
                    "full_name": s.member.full_name,
                    "phone": s.member.phone,
                    "plan_name": s.plan_name,
                    "cp_spent": s.loyalty_cp_spent,
                    "start_date": s.start_date.isoformat(),
                }
                for s in subs.select_related("member").order_by("-id")[:LIMIT]
            ]

        else:  # near
            lowest = (
                RewardTier.objects.filter(
                    gym=gym,
                    is_active=True,
                    reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT,
                )
                .order_by("cp_required")
                .first()
            )
            rows, count = [], 0
            if lowest is not None:
                threshold = (lowest.cp_required * 80 + 99) // 100  # same rule as the card
                near = Member.objects.filter(
                    gym=gym,
                    is_active=True,
                    cp_balance__gte=threshold,
                    cp_balance__lt=lowest.cp_required,
                ).order_by("-cp_balance", "full_name")
                count = near.count()
                rows = [
                    {
                        "member": m.id,
                        "full_name": m.full_name,
                        "phone": m.phone,
                        "cp_balance": m.cp_balance,
                        "cp_needed": lowest.cp_required - m.cp_balance,
                        "coupon_name": lowest.name,
                    }
                    for m in near[:LIMIT]
                ]

        return Response({"group": group, "count": count, "results": rows, **extra})


class MemberRankView(APIView):
    """One member's rank and progress. Owner and receptionist."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request, member_id):
        member = get_object_or_404(Member, id=member_id, gym=request.gym)
        total = (
            PointTransaction.objects.filter(
                gym=request.gym, member=member, source_type__in=EARN_SOURCES
            ).aggregate(t=Sum("cp_amount"))["t"]
            or 0
        )
        earned = max(total, 0)
        current, upcoming = rank_info(earned)
        return Response(
            {
                "earned": earned,
                "cp_balance": member.cp_balance,
                "rank": current,
                "next_rank": upcoming,
                "from_cp": current["cp_required"] if current else 0,
            }
        )