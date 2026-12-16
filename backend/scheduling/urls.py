from django.urls import path

from .views import (
    PublicScheduleView,
    SlotDetailView,
    SlotManagementView,
)

urlpatterns = [
    path("scheduling/slots/", SlotManagementView.as_view(), name="slot-management"),
    path(
        "scheduling/slots/<int:pk>/",
        SlotDetailView.as_view(),
        name="slot-detail",
    ),
    path(
        "discover/<slug:slug>/schedule/",
        PublicScheduleView.as_view(),
        name="public-schedule",
    ),
]