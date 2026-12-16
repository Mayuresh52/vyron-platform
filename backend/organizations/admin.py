from django.contrib import admin

from .models import Organization, Location


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "org_type", "owner", "is_active", "is_verified", "created_at")
    list_filter = ("org_type", "is_active", "is_verified", "created_at")
    search_fields = ("name", "slug", "owner__email", "contact_email")
    prepopulated_fields = {"slug": ("name",)}
    readonly_fields = ("created_at", "updated_at")
    date_hierarchy = "created_at"
    ordering = ("-created_at",)


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin):
    list_display = ("name", "organization", "is_primary", "city", "state", "country", "is_active", "created_at")
    list_filter = ("is_primary", "is_active", "country", "state", "created_at")
    search_fields = ("name", "organization__name", "address", "city")
    readonly_fields = ("created_at",)
    date_hierarchy = "created_at"
    ordering = ("-is_primary", "name")