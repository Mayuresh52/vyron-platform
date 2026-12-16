from django.contrib import admin
from .models import Sport, OrganizationSport


@admin.register(Sport)
class SportAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "category", "icon", "is_active", "display_order", "created_at"]
    list_filter = ["category", "is_active"]
    search_fields = ["name", "slug"]
    list_editable = ["is_active", "display_order"]
    ordering = ["display_order", "name"]


@admin.register(OrganizationSport)
class OrganizationSportAdmin(admin.ModelAdmin):
    list_display = ["organization", "sport", "is_primary", "created_at"]
    list_filter = ["sport__category", "is_primary"]
    search_fields = ["organization__name", "sport__name"]
    raw_id_fields = ["organization", "sport"]