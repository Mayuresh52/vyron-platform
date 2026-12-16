from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from accounts.models import User
from organizations.models import Organization, Location, OrganizationMember

from .models import Gym, GymMembership, GymSettings


class GymRegistrationSerializer(serializers.Serializer):
    # Owner details
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    # Gym details
    gym_name = serializers.CharField(max_length=150)
    address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True)
    country = serializers.CharField(min_length=2, max_length=2, default="IN")
    gym_contact_phone = serializers.CharField(
        max_length=20, required=False, allow_blank=True
    )

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )
        return value

    def validate_country(self, value):
        return value.upper()

    def validate(self, attrs):
        candidate = User(email=attrs["email"], full_name=attrs["full_name"])
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            full_name=validated_data["full_name"],
            phone=validated_data["phone"],
        )
        gym = Gym.objects.create(
            name=validated_data["gym_name"],
            address=validated_data.get("address", ""),
            city=validated_data.get("city", ""),
            state=validated_data.get("state", ""),
            country=validated_data["country"],
            contact_phone=validated_data.get("gym_contact_phone", ""),
        )
        GymSettings.objects.create(gym=gym)
        gym_membership = GymMembership.objects.create(
            user=user, gym=gym, role=GymMembership.Role.OWNER
        )

        # Create Organization for the new gym
        org = Organization.objects.create(
            name=gym.name,
            org_type=Organization.OrgType.GYM,
            owner=user,
            contact_phone=gym.contact_phone,
            is_active=gym.is_active,
        )

        # Create primary Location for the organization
        primary_location = Location.objects.create(
            organization=org,
            name="Main Branch",
            is_primary=True,
            address=gym.address,
            city=gym.city,
            state=gym.state,
            country=gym.country,
            timings=gym.timings,
            is_active=gym.is_active,
        )

        # Create OrganizationMember for the owner
        OrganizationMember.objects.create(
            organization=org,
            user=user,
            role=OrganizationMember.Role.OWNER,
            default_location=primary_location,
            is_active=True,
        )

        # Link gym to organization
        gym.organization = org
        gym.save(update_fields=["organization"])

        return {"user": user, "gym": gym}