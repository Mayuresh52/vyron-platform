"""Serializers for Organization and Location models."""

from rest_framework import serializers

from sports.serializers import SportSerializer
from .models import Location, Organization, OrganizationMember


class LocationSerializer(serializers.ModelSerializer):
    """Serializer for Location model."""

    class Meta:
        model = Location
        fields = [
            "id", "organization", "name", "is_primary",
            "address", "city", "state", "pincode", "country",
            "latitude", "longitude", "timings", "is_active", "created_at",
        ]
        read_only_fields = ["id", "organization", "created_at"]

    def validate(self, attrs):
        """Validate location data, especially primary location constraints."""
        instance = self.instance
        is_primary = attrs.get("is_primary", False)

        # Get organization from request.gym (set by HasGymAccess permission)
        request = self.context.get("request")
        org = getattr(request, "gym", None)
        if org:
            org = org.organization

        # If trying to set this as primary
        if is_primary and org:
            # Check if there's already a primary location
            existing_primary = Location.objects.filter(
                organization=org,
                is_primary=True
            ).exclude(pk=instance.pk if instance else None)

            if existing_primary.exists():
                # Unset the other primary location atomically
                Location.objects.filter(
                    organization=org,
                    is_primary=True
                ).exclude(pk=instance.pk if instance else None).update(is_primary=False)

        # If trying to unset the primary flag on the current primary location
        if instance and instance.is_primary and not is_primary:
            # Check if there are other locations in the organization
            org = instance.organization
            other_locations = Location.objects.filter(
                organization=org,
                is_primary=False,
                is_active=True
            ).exists()

            if not other_locations:
                raise serializers.ValidationError(
                    "Assign another location as primary first."
                )

        return attrs

    def create(self, validated_data):
        """Create location - organization is already set by perform_create in view."""
        return super().create(validated_data)

    def update(self, instance, validated_data):
        """Update location, handling primary location logic."""
        is_primary = validated_data.get("is_primary", instance.is_primary)

        # If setting this as primary, unset others first
        if is_primary and not instance.is_primary:
            org = instance.organization
            Location.objects.filter(
                organization=org,
                is_primary=True
            ).update(is_primary=False)

        # If unsetting primary on the only primary
        if not is_primary and instance.is_primary:
            org = instance.organization
            other_locations = Location.objects.filter(
                organization=org,
                is_active=True,
                is_primary=False
            ).exists()

            if not other_locations:
                raise serializers.ValidationError(
                    "Assign another location as primary first."
                )

        return super().update(instance, validated_data)

    def perform_destroy(self, instance):
        """Soft delete (deactivate) a location, preventing deletion of primary."""
        if instance.is_primary:
            # Check if there's another primary or at least one other location
            primary_exists = Location.objects.filter(
                organization=instance.organization,
                is_primary=True,
                is_active=True
            ).exclude(pk=instance.pk).exists()

            other_location_exists = Location.objects.filter(
                organization=instance.organization,
                is_active=True
            ).exclude(pk=instance.pk).exists()

            if not primary_exists and not other_location_exists:
                # This is the only location - deactivate but allow
                pass

        instance.is_active = False
        instance.save()


class OrganizationSerializer(serializers.ModelSerializer):
    """Serializer for Organization model."""

    locations = LocationSerializer(many=True, read_only=True)
    sports = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id", "name", "slug", "org_type", "owner",
            "description", "contact_email", "contact_phone",
            "is_verified", "is_active", "created_at", "updated_at",
            "locations",
            "sports",
        ]
        read_only_fields = [
            "id", "slug", "org_type", "owner",
            "is_verified", "is_active", "created_at", "updated_at",
        ]

    def get_sports(self, obj):
        """Return organization's tagged sports."""
        org_sports = obj.org_sports.select_related("sport").order_by(
            "-is_primary", "sport__display_order", "sport__name"
        )
        return [
            {
                "id": os.sport.id,
                "name": os.sport.name,
                "slug": os.sport.slug,
                "category": os.sport.category,
                "icon": os.sport.icon,
                "is_primary": os.is_primary,
            }
            for os in org_sports
        ]


class OrganizationMemberSerializer(serializers.ModelSerializer):
    """Serializer for OrganizationMember model."""

    organization = OrganizationSerializer(read_only=True)
    default_location = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationMember
        fields = [
            "id", "organization", "role", "default_location",
            "is_active", "joined_at",
        ]
        read_only_fields = ["id", "role", "is_active", "joined_at"]

    def get_default_location(self, obj):
        if obj.default_location:
            return {
                "id": obj.default_location.id,
                "name": obj.default_location.name,
            }
        return None