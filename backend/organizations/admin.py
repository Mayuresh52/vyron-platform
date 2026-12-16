from django.contrib import admin

from .models import Location, Organization, OrganizationMember, OrganizationProfile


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


@admin.register(OrganizationMember)
class OrganizationMemberAdmin(admin.ModelAdmin):
    list_display = ("user", "organization", "role", "default_location", "is_active", "joined_at")
    list_filter = ("role", "is_active", "organization", "joined_at")
    search_fields = ("user__email", "organization__name")
    readonly_fields = ("joined_at", "updated_at")
    date_hierarchy = "joined_at"
    ordering = ("-joined_at",)


@admin.register(OrganizationProfile)
class OrganizationProfileAdmin(admin.ModelAdmin):
    list_display = ("organization", "is_public", "starting_price_inr", "whatsapp_number", "updated_at")
    list_filter = ("is_public", "updated_at")
    search_fields = ("organization__name", "organization__slug", "tagline", "whatsapp_number")
    readonly_fields = ("updated_at",)