from rest_framework import serializers
from .models import Sport, OrganizationSport


class SportSerializer(serializers.ModelSerializer):
    """Serializer for Sport model - read-only public catalog."""

    class Meta:
        model = Sport
        fields = [
            "id",
            "name",
            "slug",
            "category",
            "icon",
            "is_active",
            "display_order",
        ]
        read_only_fields = fields


class OrganizationSportSerializer(serializers.ModelSerializer):
    """Serializer for OrganizationSport model - org admin CRUD."""

    sport = SportSerializer(read_only=True)
    sport_id = serializers.PrimaryKeyRelatedField(
        queryset=Sport.objects.filter(is_active=True),
        source="sport",
        write_only=True,
    )

    class Meta:
        model = OrganizationSport
        fields = [
            "id",
            "sport",
            "sport_id",
            "is_primary",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "sport", "created_at"]

    def validate(self, attrs):
        """Validate org-sport assignment."""
        request = self.context.get("request")
        org = getattr(request, "organization", None)

        if not org:
            raise serializers.ValidationError("Organization context required.")

        # Check if sport already assigned to this org
        sport = attrs.get("sport")
        if sport and not self.instance:
            if OrganizationSport.objects.filter(organization=org, sport=sport).exists():
                raise serializers.ValidationError(
                    {"sport_id": "This sport is already assigned to the organization."}
                )

        # If setting as primary, unset other primary
        if attrs.get("is_primary") and not self.instance:
            OrganizationSport.objects.filter(organization=org, is_primary=True).update(
                is_primary=False
            )

        return attrs