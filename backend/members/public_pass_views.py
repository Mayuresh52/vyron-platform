from django.db.models import Sum
from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from loyalty.models import PointTransaction
from loyalty.ranks import EARN_SOURCES, rank_info
from loyalty.services import get_config, reward_status
from memberships.models import MemberSubscription

from .models import Member


class PublicPassThrottle(AnonRateThrottle):
    scope = "public_pass"
    rate = "30/min"


class PublicMemberPassView(APIView):
    """Anyone holding a member's private link can read that one member's points page."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicPassThrottle]

    def get(self, request, token):
        member = get_object_or_404(
            Member.objects.select_related("gym"), public_token=token, is_active=True
        )
        gym = member.gym

        plan = None
        sub = (
            MemberSubscription.objects.filter(gym=gym, member=member, is_cancelled=False)
            .order_by("-end_date")
            .first()
        )
        if sub:
            plan = {
                "name": sub.plan_name,
                "start_date": sub.start_date,
                "end_date": sub.end_date,
            }

        loyalty = {"enabled": False}
        if get_config(gym).is_enabled:
            earned = (
                PointTransaction.objects.filter(
                    gym=gym, member=member, source_type__in=EARN_SOURCES
                ).aggregate(t=Sum("cp_amount"))["t"]
                or 0
            )
            current, upcoming = rank_info(earned)
            status = reward_status(gym, member)
            loyalty = {
                "enabled": True,
                "cp_balance": member.cp_balance,
                "earned": earned,
                "rank": current,
                "next_rank": upcoming,
                "ready_reward": status["ready_tier"],
                "next_reward": status["next_tier"],
            }

        response = Response(
            {
                "gym": {"name": gym.name, "contact_phone": gym.contact_phone},
                "member_name": member.full_name,
                "code": f"GM-{member.qr_token}",
                "plan": plan,
                "loyalty": loyalty,
            }
        )
        response["Cache-Control"] = "no-store"
        return response