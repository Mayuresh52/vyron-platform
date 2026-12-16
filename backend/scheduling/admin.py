from django.contrib import admin

from .models import SessionSlot, SlotBooking


@admin.register(SessionSlot)
class SessionSlotAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "gym",
        "sport",
        "slot_type",
        "start_time",
        "end_time",
        "capacity",
        "booked_count",
        "spots_left",
        "is_active",
        "price",
    )
    list_filter = ("slot_type", "is_active", "gym", "sport")
    search_fields = ("title", "gym__name", "coach_name")
    date_hierarchy = "start_time"
    raw_id_fields = ("gym", "sport")

    fieldsets = (
        (None, {"fields": ("gym", "sport", "title", "slot_type", "coach_name")}),
        ("Timing", {"fields": ("start_time", "end_time", "capacity", "booked_count")}),
        ("Pricing", {"fields": ("price", "is_active")}),
        ("Meta", {"fields": ("created_at",)}),
    )


@admin.register(SlotBooking)
class SlotBookingAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "slot",
        "status",
        "booked_at",
        "cancelled_at",
    )
    list_filter = ("status", "slot", "user")
    search_fields = ("user__email", "slot__title", "slot__gym__name")
    date_hierarchy = "booked_at"
    raw_id_fields = ("user", "slot")

    fieldsets = (
        (None, {"fields": ("user", "slot", "member", "status")}),
        ("Timing", {"fields": ("booked_at", "cancelled_at")}),
    )
