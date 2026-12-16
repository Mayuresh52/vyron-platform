from django.db.models import Sum
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess, TenantModelViewSet
from members.models import Member
from memberships.models import MemberSubscription

from .models import PointTransaction, RewardTier
from .serializers import LoyaltyConfigSerializer, RewardTierSerializer
from .services import get_config

Role = GymMembership.Role
Source = PointTransaction.SourceType


class LoyaltyConfigView(APIView):
    """GET / PATCH the gym's CP settings. Owner only."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)

    def get(self, request):
        config = get_config(request.gym)
        return Response(LoyaltyConfigSerializer(config, context={"request": request}).data)

    def patch(self, request):
        config = get_config(request.gym)
        serializer = LoyaltyConfigSerializer(
            config, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class RewardTierViewSet(TenantModelViewSet):
    """Coupon rules. Owner only. Deactivated (is_active), never deleted."""

    queryset = RewardTier.objects.prefetch_related("applicable_plans")
    serializer_class = RewardTierSerializer
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)
    http_method_names = ["get", "post", "patch", "head", "options"]


class LoyaltyStatsView(APIView):
    """The three numbers on top of the Rewards screen. Owner only."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)

    def get(self, request):
        gym = request.gym

        # CP given out, after taking back reversals (coupon refunds are not "issued").
        issued = (
            PointTransaction.objects.filter(
                gym=gym,
                source_type__in=[Source.CHECKIN, Source.PLAN_BONUS, Source.MANUAL_ADJUSTMENT],
            ).aggregate(total=Sum("cp_amount"))["total"]
            or 0
        )

        # Renewals that used a coupon and were not cancelled afterwards.
        redeemed = MemberSubscription.objects.filter(
            gym=gym, loyalty_cp_spent__gt=0, is_cancelled=False
        ).count()

        # "Near" = has at least 80% of the cheapest active coupon, but not all of it.
        lowest = (
            RewardTier.objects.filter(
                gym=gym,
                is_active=True,
                reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT,
            )
            .order_by("cp_required")
            .first()
        )
        near = 0
        threshold = None
        if lowest is not None:
            threshold = (lowest.cp_required * 80 + 99) // 100  # 80%, rounded up
            near = Member.objects.filter(
                gym=gym,
                is_active=True,
                cp_balance__gte=threshold,
                cp_balance__lt=lowest.cp_required,
            ).count()

        return Response(
            {
                "total_cp_issued": issued,
                "coupons_redeemed": redeemed,
                "members_near_reward": near,
                "lowest_coupon_cp": lowest.cp_required if lowest else None,
                "near_reward_from_cp": threshold,
            }
        )