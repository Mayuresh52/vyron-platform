from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from gyms.models import GymMembership
from members.models import Member

from .models import TrainerAssignment


class TrainerAssignmentSerializer(serializers.ModelSerializer):
    member = GymScopedPrimaryKeyField(queryset=Member.objects.filter(is_active=True))
    trainer = GymScopedPrimaryKeyField(
        queryset=GymMembership.objects.filter(
            role=GymMembership.Role.TRAINER, is_active=True
        )
    )
    member_name = serializers.CharField(source="member.full_name", read_only=True)
    member_phone = serializers.CharField(source="member.phone", read_only=True)
    trainer_email = serializers.CharField(source="trainer.user.email", read_only=True)

    class Meta:
        model = TrainerAssignment
        fields = [
            "id",
            "member",
            "member_name",
            "member_phone",
            "trainer",
            "trainer_email",
            "assigned_at",
            "unassigned_at",
            "is_active",
        ]
        read_only_fields = ["assigned_at", "unassigned_at", "is_active"]

    def validate_member(self, member):
        if TrainerAssignment.objects.filter(member=member, is_active=True).exists():
            raise serializers.ValidationError(
                "This member already has a trainer. Unassign first."
            )
        return member