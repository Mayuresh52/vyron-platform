from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess

User = get_user_model()
Role = GymMembership.Role
STAFF_ROLES = [Role.RECEPTIONIST, Role.TRAINER]


def check_password(value):
    try:
        validate_password(value)
    except DjangoValidationError as error:
        raise serializers.ValidationError(list(error.messages))
    return value


class StaffCreateSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    full_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    role = serializers.ChoiceField(choices=["receptionist", "trainer"])

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("This login ID is already taken.")
        return value

    def validate_password(self, value):
        return check_password(value)


class PasswordResetSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        return check_password(value)


class StaffCreateView(APIView):
    """Owner creates a receptionist or trainer login directly. No email needed."""

    permission_classes = [IsAuthenticated, HasGymAccess]
    read_roles = [Role.OWNER]
    write_roles = [Role.OWNER]

    def post(self, request):
        serializer = StaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=data["email"],
                    password=data["password"],
                    full_name=data["full_name"].strip(),
                )
                membership = GymMembership.objects.create(
                    user=user, gym=request.gym, role=data["role"]
                )
        except IntegrityError:
            return Response(
                {"detail": "This login ID is already taken."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "id": membership.id,
                "email": user.email,
                "full_name": user.full_name,
                "role": membership.role,
            },
            status=status.HTTP_201_CREATED,
        )


class StaffPasswordResetView(APIView):
    """Owner sets a new password for one of his own staff."""

    permission_classes = [IsAuthenticated, HasGymAccess]
    read_roles = [Role.OWNER]
    write_roles = [Role.OWNER]

    def post(self, request, membership_id):
        membership = get_object_or_404(
            GymMembership.objects.select_related("user"),
            id=membership_id,
            gym=request.gym,
            role__in=STAFF_ROLES,
            is_active=True,
        )
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = membership.user
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])
        return Response({"message": "Password changed."})