from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from members.models import Member

from .models import Attendance


class AttendanceSerializer(serializers.ModelSerializer):
    member = GymScopedPrimaryKeyField(queryset=Member.objects.all())
    member_name = serializers.CharField(source="member.full_name", read_only=True)
    # Input only: "admit anyway". It is never stored as sent. The server
    # records was_override only when an override was actually needed.
    override = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = Attendance
        fields = [
            "id",
            "member",
            "member_name",
            "checked_in_at",
            "date",
            "was_override",
            "override",
        ]
        read_only_fields = ["checked_in_at", "date", "was_override"]