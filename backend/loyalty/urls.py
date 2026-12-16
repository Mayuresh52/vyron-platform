from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import LoyaltyConfigView, LoyaltyStatsView, RewardTierViewSet
from .coupon_views import MemberCouponsView
from .insight_views import LoyaltyListView, MemberRankView

router = DefaultRouter()
router.register("reward-tiers", RewardTierViewSet, basename="reward-tier")

urlpatterns = [
    path("loyalty/config/", LoyaltyConfigView.as_view(), name="loyalty-config"),
    path("loyalty/stats/", LoyaltyStatsView.as_view(), name="loyalty-stats"),
    path("loyalty/lists/", LoyaltyListView.as_view(), name="loyalty-lists"),
    path("members/<int:member_id>/coupons/", MemberCouponsView.as_view(), name="member-coupons"),
    path("members/<int:member_id>/rank/", MemberRankView.as_view(), name="member-rank"),
] + router.urls