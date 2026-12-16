from django.urls import path
from rest_framework.routers import DefaultRouter

from .pass_link_views import MemberPassLinkView
from .pass_views import MemberPassView
from .public_pass_views import PublicMemberPassView
from .views import MemberViewSet

router = DefaultRouter()
router.register("members", MemberViewSet, basename="member")

urlpatterns = [
    path("members/<int:member_id>/pass/", MemberPassView.as_view(), name="member-pass"),
    path(
        "members/<int:member_id>/pass-link/",
        MemberPassLinkView.as_view(),
        name="member-pass-link",
    ),
    path("pass/<str:token>/", PublicMemberPassView.as_view(), name="public-member-pass"),
] + router.urls