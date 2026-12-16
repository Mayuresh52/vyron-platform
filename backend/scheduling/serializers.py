from rest_framework import serializers

from .models import SessionSlot


class SessionSlotSerializer(serializers.ModelSerializer):
    """Serializer for SessionSlot — read & write for owner/staff, public preview."""

    sport_name = serializers.CharField(
        read_only=True,
        default=None,
        source="sport.name",
    )

    class Meta:
        model = SessionSlot
        fields = [
            "id",
            "title",
            "slot_type",
            "sport",
            "sport_name",
            "coach_name",
            "start_time",
            "end_time",
            "capacity",
            "booked_count",
            "spots_left",
            "price",
            "is_active",
        ]
        read_only_fields = [
            "id",
            "sport_name",
            "booked_count",
            "spots_left",
        ]

    def validate(self, attrs):
        start_time = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end_time = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start_time and end_time and end_time <= start_time:
            raise serializers.ValidationError(
                {"end_time": "end_time must be after start_time."}
            )

        capacity = attrs.get("capacity", getattr(self.instance, "capacity", 20))
        if capacity is not None and capacity < 1:
            raise serializers.ValidationError(
                {"capacity": "capacity must be at least 1."}
            )

        return attrs