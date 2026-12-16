from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import MemberImport

SUMMARY_FIELDS = [
    "id", "filename", "status", "total_rows", "valid_count", "invalid_count",
    "duplicate_count", "imported_count", "skipped_count", "created_at",
    "confirmed_at", "undone_at", "created_by_name", "can_undo",
]


class ImportSummarySerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    can_undo = serializers.SerializerMethodField()

    class Meta:
        model = MemberImport
        fields = SUMMARY_FIELDS
        read_only_fields = SUMMARY_FIELDS

    def get_created_by_name(self, obj):
        user = obj.created_by
        if user is None:
            return ""
        full = getattr(user, "get_full_name", None)
        name = full() if callable(full) else ""
        return (name or "").strip() or getattr(user, "email", "") or ""

    def get_can_undo(self, obj):
        return bool(
            obj.status == MemberImport.Status.COMPLETED
            and obj.confirmed_at
            and not obj.undone_at
            and timezone.now() - obj.confirmed_at <= timedelta(hours=24)
        )


class ImportDetailSerializer(ImportSummarySerializer):
    class Meta(ImportSummarySerializer.Meta):
        fields = SUMMARY_FIELDS + ["rows"]
        read_only_fields = fields