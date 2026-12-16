"""Serializers for Organization, Location, and OrganizationProfile models."""

from rest_framework import serializers

from sports.serializers import SportSerializer
from .models import Location, Organization, OrganizationMember, OrganizationProfile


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

        request = self.context.get("request")
        org = getattr(request, "gym", None)
        if org:
            org = org.organization

        if is_primary and org:
            existing_primary = Location.objects.filter(
                organization=org,
                is_primary=True
            ).exclude(pk=instance.pk if instance else None)

            if existing_primary.exists():
                Location.objects.filter(
                    organization=org,
                    is_primary=True
                ).exclude(pk=instance.pk if instance else None).update(is_primary=False)

        if instance and instance.is_primary and not is_primary:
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
        return super().create(validated_data)

    def update(self, instance, validated_data):
        is_primary = validated_data.get("is_primary", instance.is_primary)

        if is_primary and not instance.is_primary:
            org = instance.organization
            Location.objects.filter(
                organization=org,
                is_primary=True
            ).update(is_primary=False)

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
        instance.is_active = False
        instance.save()


class OrganizationProfileSerializer(serializers.ModelSerializer):
    """Serializer for managing and reading an Organization's public profile."""

    organization_id = serializers.IntegerField(source="organization.id", read_only=True)
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    organization_slug = serializers.CharField(source="organization.slug", read_only=True)

    class Meta:
        model = OrganizationProfile
        fields = [
            "id",
            "organization_id",
            "organization_name",
            "organization_slug",
            "tagline",
            "bio",
            "logo_url",
            "cover_image_url",
            "gallery_urls",
            "amenities",
            "operating_hours",
            "whatsapp_number",
            "instagram_handle",
            "website_url",
            "starting_price_inr",
            "is_public",
            "updated_at",
        ]
        read_only_fields = ["id", "organization_id", "organization_name", "organization_slug", "updated_at"]

    def validate_amenities(self, value):
        if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
            raise serializers.ValidationError("Amenities must be a list of strings.")
        # Normalize & deduplicate preserving order
        seen = set()
        cleaned = []
        for item in value:
            norm = item.strip()
            if norm and norm.lower() not in seen:
                seen.add(norm.lower())
                cleaned.append(norm)
        return cleaned

    def validate_gallery_urls(self, value):
        if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
            raise serializers.ValidationError("Gallery URLs must be a list of strings.")
        if len(value) > 12:
            raise serializers.ValidationError("Maximum 12 gallery images allowed.")
        return [u.strip() for u in value if u.strip()]

    def validate_operating_hours(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Operating hours must be a JSON object.")
        return value

    def validate_instagram_handle(self, value):
        return value.strip().lstrip("@")


class OrganizationSerializer(serializers.ModelSerializer):
    """Serializer for Organization model."""

    locations = LocationSerializer(many=True, read_only=True)
    sports = serializers.SerializerMethodField()
    profile = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id", "name", "slug", "org_type", "owner",
            "description", "contact_email", "contact_phone",
            "is_verified", "is_active", "created_at", "updated_at",
            "locations",
            "sports",
            "profile",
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

    def get_profile(self, obj):
        """Return public profile summary if created, else sensible defaults."""
        profile = getattr(obj, "profile", None)
        if profile is None:
            return {
                "tagline": "",
                "bio": obj.description or "",
                "logo_url": "",
                "cover_image_url": "",
                "gallery_urls": [],
                "amenities": [],
                "operating_hours": {},
                "whatsapp_number": obj.contact_phone or "",
                "instagram_handle": "",
                "website_url": "",
                "starting_price_inr": None,
                "is_public": False,
            }
        return OrganizationProfileSerializer(profile).data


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