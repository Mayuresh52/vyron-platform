from django.urls import path

from .booking_views import (
    MyBookingsView,
    SlotBookingCancelView,
    SlotBookingView,
)
from .views import (
    PublicScheduleView,
    SlotDetailView,
    SlotManagementView,
)

urlpatterns = [
    # Owner/Staff schedule management
    path("scheduling/slots/", SlotManagementView.as_view(), name="slot-management"),
    path(
        "scheduling/slots/<int:pk>/",
        SlotDetailView.as_view(),
        name="slot-detail",
    ),
    # Member booking & waitlists
    path(
        "scheduling/slots/<int:slot_id>/book/",
        SlotBookingView.as_view(),
        name="slot-book",
    ),
    path(
        "scheduling/bookings/<int:booking_id>/cancel/",
        SlotBookingCancelView.as_view(),
        name="slot-booking-cancel",
    ),
    path(
        "scheduling/my-bookings/",
        MyBookingsView.as_view(),
        name="my-bookings",
    ),
    # Public facility schedule
    path(
        "discover/<slug:slug>/schedule/",
        PublicScheduleView.as_view(),
        name="public-schedule",
    ),
]