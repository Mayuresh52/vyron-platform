from django.contrib import admin

from .models import SessionSlot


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
