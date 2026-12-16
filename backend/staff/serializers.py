
from rest_framework import serializers

from .models import Invitation
from gyms.models import GymMembership


class InvitationCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(
        choices=Invitation.Role.choices
    )

    def validate_email(self, value):
        return value.strip().lower()


class InvitationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Invitation
        fields = [
            "id",
            "email",
            "role",
            "expires_at",
            "accepted_at",
            "created_at",
        ]
        read_only_fields = fields


class InvitationAcceptSerializer(serializers.Serializer):
    token = serializers.CharField()

    full_name = serializers.CharField(
        max_length=150,
        required=False,
    )

    password = serializers.CharField(
        write_only=True,
        required=False,
        trim_whitespace=False,
    )


class StaffMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True,
    )

    full_name = serializers.CharField(
        source="user.full_name",
        read_only=True,
    )

    email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )

    phone = serializers.CharField(
        source="user.phone",
        read_only=True,
    )

    last_login = serializers.DateTimeField(
        source="user.last_login",
        read_only=True,
    )
    class Meta:
        model = GymMembership
        fields = [
            "id",
            "user_id",
            "full_name",
            "email",
            "phone",
            "last_login",
            "role",
            "is_active",
            "created_at",
        ]
        read_only_fields = fields


class StaffRoleUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(
        choices=[
            (
                GymMembership.Role.RECEPTIONIST,
                "Receptionist",
            ),
            (
                GymMembership.Role.TRAINER,
                "Trainer",
            ),
        ]
    )
