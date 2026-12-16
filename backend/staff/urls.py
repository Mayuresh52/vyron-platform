from django.urls import path
from .direct import StaffCreateView, StaffPasswordResetView
from .views import (
    InvitationListCreateView,
    InvitationAcceptView,
    InvitationRevokeView,
    StaffListView,
    StaffMemberDetailView,
)

urlpatterns = [
    path(
        "staff/invitations/",
        InvitationListCreateView.as_view(),
        name="staff-invitations",
    ),
    path(
        "staff/invitations/<int:invitation_id>/",
        InvitationRevokeView.as_view(),
        name="staff-revoke-invitation",
    ),
    path(
        "staff/accept-invitation/",
        InvitationAcceptView.as_view(),
        name="staff-accept-invitation",
    ),
    path(
        "staff/members/",
        StaffListView.as_view(),
        name="staff-members",
    ),
    path(
        "staff/members/<int:membership_id>/",
        StaffMemberDetailView.as_view(),
        name="staff-member-detail",
    ),
    path("staff/create/", StaffCreateView.as_view(), name="staff-create"),
    path(
        "staff/members/<int:membership_id>/reset-password/",
        StaffPasswordResetView.as_view(),
        name="staff-reset-password",
    ),    
]
