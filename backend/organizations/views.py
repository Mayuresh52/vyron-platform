"""Views for Organization, Location, and OrganizationProfile management."""

from django.db import IntegrityError
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from .models import Location, Organization, OrganizationMember, OrganizationProfile
from .serializers import (
    LocationSerializer,
    OrganizationMemberSerializer,
    OrganizationProfileSerializer,
    OrganizationSerializer,
)
from .tenancy import HasOrganizationAccess


Role = GymMembership.Role


class OrganizationView(APIView):
    """View for retrieving and updating the current user's organization.

    GET /api/organizations/current/ - Retrieve organization details
    PATCH /api/organizations/current/ - Update organization details
    """

    permission_classes = [HasOrganizationAccess]
    read_roles = (
        Role.OWNER,
        OrganizationMember.Role.ADMIN,
        Role.RECEPTIONIST,
        Role.TRAINER,
        OrganizationMember.Role.COACH,
        OrganizationMember.Role.MEMBER,
    )
    write_roles = (Role.OWNER, OrganizationMember.Role.ADMIN)

    def get(self, request):
        """Retrieve current organization details."""
        org = request.organization
        serializer = OrganizationSerializer(org)
        return Response(serializer.data)

    def patch(self, request):
        """Update current organization details."""
        org = request.organization
        serializer = OrganizationSerializer(
            org, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class OrganizationProfileView(APIView):
    """View for retrieving and updating the current organization's public profile.

    GET /api/organizations/current/profile/ - Retrieve (or auto-initialize) public profile
    PATCH /api/organizations/current/profile/ - Update public listing, amenities, hours, visibility
    """

    permission_classes = [HasOrganizationAccess]
    read_roles = (
        Role.OWNER,
        OrganizationMember.Role.ADMIN,
        Role.RECEPTIONIST,
        Role.TRAINER,
        OrganizationMember.Role.COACH,
        OrganizationMember.Role.MEMBER,
        OrganizationMember.Role.CONSUMER,
    )
    write_roles = (Role.OWNER, OrganizationMember.Role.ADMIN)

    def _get_or_create_profile(self, org):
        profile, _ = OrganizationProfile.objects.get_or_create(
            organization=org,
            defaults={
                "bio": org.description or "",
                "whatsapp_number": org.contact_phone or "",
            },
        )
        return profile

    def get(self, request):
        """Retrieve current organization's public profile."""
        profile = self._get_or_create_profile(request.organization)
        serializer = OrganizationProfileSerializer(profile)
        return Response(serializer.data)

    def patch(self, request):
        """Update current organization's public profile."""
        profile = self._get_or_create_profile(request.organization)
        serializer = OrganizationProfileSerializer(
            profile, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class MyOrganizationsView(APIView):
    """View for listing all organizations the user has access to.

    GET /api/organizations/mine/ - List all active organizations for the user
    """

    permission_classes = [HasOrganizationAccess]
    read_roles = (
        Role.OWNER,
        OrganizationMember.Role.ADMIN,
        Role.RECEPTIONIST,
        Role.TRAINER,
        OrganizationMember.Role.COACH,
        OrganizationMember.Role.MEMBER,
        OrganizationMember.Role.CONSUMER,
    )
    write_roles = None

    def get(self, request):
        """List all organizations the user is a member of."""
        memberships = OrganizationMember.objects.select_related(
            "organization", "organization__profile", "default_location"
        ).filter(
            user=request.user,
            is_active=True,
            organization__is_active=True
        ).order_by("-joined_at")

        serializer = OrganizationMemberSerializer(memberships, many=True)
        return Response(serializer.data)


class LocationViewSet(viewsets.ModelViewSet):
    """ViewSet for managing locations within the current organization."""

    queryset = Location.objects.all()
    serializer_class = LocationSerializer
    permission_classes = [HasOrganizationAccess]
    read_roles = (
        Role.OWNER,
        OrganizationMember.Role.ADMIN,
        Role.RECEPTIONIST,
        Role.TRAINER,
        OrganizationMember.Role.COACH,
    )
    write_roles = (Role.OWNER, OrganizationMember.Role.ADMIN)

    def get_queryset(self):
        """Filter locations to only those in the user's organization."""
        org = getattr(self.request, "organization", None)
        if org is None:
            return Location.objects.none()
        return super().get_queryset().filter(organization=org)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["request"] = self.request
        return context

    def perform_create(self, serializer):
        """Stamp the organization from the authenticated user."""
        org = self.request.organization
        serializer.save(organization=org)

    def perform_update(self, serializer):
        """Handle primary location logic in update."""
        instance = serializer.save()
        return instance

    def destroy(self, request, *args, **kwargs):
        """Soft delete (deactivate) a location instead of hard delete."""
        instance = self.get_object()

        if instance.is_primary:
            org = instance.organization
            other_locations = Location.objects.filter(
                organization=org,
                is_active=True
            ).exclude(pk=instance.pk).count()

            if other_locations == 0:
                pass
            else:
                has_primary = Location.objects.filter(
                    organization=org,
                    is_primary=True,
                    is_active=True
                ).exclude(pk=instance.pk).exists()

                if not has_primary:
                    raise ValidationError(
                        "Cannot deactivate the primary location without setting another as primary first."
                    )

        instance.is_active = False
        instance.save(update_fields=["is_active"])

        return Response(status=status.HTTP_204_NO_CONTENT)