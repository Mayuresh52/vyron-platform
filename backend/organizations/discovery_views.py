"""Public unauthenticated discovery API for VYRON sports & fitness facilities."""

from django.db.models import Q
from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny

from .models import Location, Organization


class PublicLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = [
            "id",
            "name",
            "is_primary",
            "address",
            "city",
            "state",
            "pincode",
            "country",
            "latitude",
            "longitude",
            "timings",
        ]


class PublicOrganizationSerializer(serializers.ModelSerializer):
    """Public-safe directory representation of a verified/public Organization."""

    tagline = serializers.CharField(source="profile.tagline", default="")
    bio = serializers.CharField(source="profile.bio", default="")
    logo_url = serializers.CharField(source="profile.logo_url", default="")
    cover_image_url = serializers.CharField(source="profile.cover_image_url", default="")
    gallery_urls = serializers.JSONField(source="profile.gallery_urls", default=list)
    amenities = serializers.JSONField(source="profile.amenities", default=list)
    operating_hours = serializers.JSONField(source="profile.operating_hours", default=dict)
    whatsapp_number = serializers.CharField(source="profile.whatsapp_number", default="")
    instagram_handle = serializers.CharField(source="profile.instagram_handle", default="")
    website_url = serializers.CharField(source="profile.website_url", default="")
    starting_price_inr = serializers.IntegerField(
        source="profile.starting_price_inr", allow_null=True, default=None
    )
    locations = serializers.SerializerMethodField()
    sports = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "slug",
            "org_type",
            "is_verified",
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
            "locations",
            "sports",
        ]

    def get_locations(self, obj):
        active_locs = [loc for loc in obj.locations.all() if loc.is_active]
        return PublicLocationSerializer(active_locs, many=True).data

    def get_sports(self, obj):
        links = sorted(
            obj.org_sports.all(),
            key=lambda link: (not link.is_primary, link.sport.display_order, link.sport.name),
        )
        return [
            {
                "id": link.sport.id,
                "name": link.sport.name,
                "slug": link.sport.slug,
                "category": link.sport.category,
                "icon": link.sport.icon,
                "is_primary": link.is_primary,
            }
            for link in links
            if link.sport.is_active
        ]


def _public_org_queryset():
    return (
        Organization.objects.select_related("profile")
        .prefetch_related("locations", "org_sports__sport")
        .filter(is_active=True, profile__is_public=True)
        .order_by("-is_verified", "name")
    )


class PublicDiscoverListView(generics.ListAPIView):
    """GET /api/discover/ — Public directory search & filter."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = PublicOrganizationSerializer
    pagination_class = None

    def get_queryset(self):
        qs = _public_org_queryset()
        params = self.request.query_params

        q = (params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(profile__tagline__icontains=q)
                | Q(profile__bio__icontains=q)
                | Q(locations__city__icontains=q)
                | Q(locations__address__icontains=q)
            )

        city = (params.get("city") or "").strip()
        if city:
            qs = qs.filter(locations__city__icontains=city, locations__is_active=True)

        sport_slug = (params.get("sport") or "").strip()
        if sport_slug:
            qs = qs.filter(org_sports__sport__slug=sport_slug, org_sports__sport__is_active=True)

        org_type = (params.get("org_type") or "").strip()
        if org_type:
            qs = qs.filter(org_type=org_type)

        qs = qs.distinct()

        amenity = (params.get("amenity") or "").strip().lower()
        if amenity:
            return [
                org
                for org in qs
                if any(amenity in str(a).lower() for a in (org.profile.amenities or []))
            ]

        return qs


class PublicDiscoverDetailView(generics.RetrieveAPIView):
    """GET /api/discover/<slug>/ — Public facility profile by slug."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = PublicOrganizationSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return _public_org_queryset()