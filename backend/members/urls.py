from django.urls import path
from rest_framework.routers import DefaultRouter

from .claim_views import MemberClaimView
from .pass_link_views import MemberPassLinkView
from .pass_views import MemberPassView
from .portal_views import (
    MemberPortalSummaryView,
    MemberPortalPassesView,
    MemberPortalWorkoutsView,
    MemberPortalReceiptsView,
)
from .public_pass_views import PublicMemberPassView
from .views import MemberViewSet

router = DefaultRouter()
router.register("members", MemberViewSet, basename="member")

urlpatterns = [
    path("members/claim/", MemberClaimView.as_view(), name="member-claim"),
    path("members/portal-summary/", MemberPortalSummaryView.as_view(), name="member-portal-summary"),
    path("members/portal/passes/", MemberPortalPassesView.as_view(), name="member-portal-passes"),
    path("members/portal/workouts/", MemberPortalWorkoutsView.as_view(), name="member-portal-workouts"),
    path("members/portal/receipts/", MemberPortalReceiptsView.as_view(), name="member-portal-receipts"),
    path("members/<int:member_id>/pass/", MemberPassView.as_view(), name="member-pass"),
    path(
        "members/<int:member_id>/pass-link/",
        MemberPassLinkView.as_view(),
        name="member-pass-link",
    ),
    path("pass/<str:token>/", PublicMemberPassView.as_view(), name="public-member-pass"),
] + router.urls