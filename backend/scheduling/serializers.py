from rest_framework import serializers

from .models import SessionSlot, SlotBooking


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
            "free_for_members",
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


class SlotBookingSerializer(serializers.ModelSerializer):
    """Serializer for SlotBooking with flattened slot and facility details."""

    slot_id = serializers.IntegerField(source="slot.id", read_only=True)
    slot_title = serializers.CharField(source="slot.title", read_only=True)
    slot_type = serializers.CharField(source="slot.slot_type", read_only=True)
    coach_name = serializers.CharField(source="slot.coach_name", read_only=True)
    start_time = serializers.DateTimeField(source="slot.start_time", read_only=True)
    end_time = serializers.DateTimeField(source="slot.end_time", read_only=True)
    price = serializers.DecimalField(
        source="slot.price", max_digits=10, decimal_places=2, read_only=True
    )
    gym_name = serializers.CharField(source="slot.gym.name", read_only=True)
    organization_name = serializers.CharField(
        source="slot.gym.organization.name", read_only=True, default=None
    )

    class Meta:
        model = SlotBooking
        fields = [
            "id",
            "status",
            "booked_at",
            "cancelled_at",
            "member_id",
            "slot_id",
            "slot_title",
            "slot_type",
            "coach_name",
            "start_time",
            "end_time",
            "price",
            "gym_name",
            "organization_name",
        ]
        read_only_fields = fields
