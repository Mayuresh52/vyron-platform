"""Views for Organization and Location management."""

from django.db import IntegrityError
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess
from .models import Location, Organization
from .serializers import LocationSerializer, OrganizationSerializer


Role = GymMembership.Role


class HasOrganizationAccess(HasGymAccess):
    """Permission for organization-level access.

    Checks that the user has access to an organization through their gym membership.
    Extends HasGymAccess but requires gym.organization to exist.
    """

    message = "You do not have access to this organization."

    def has_permission(self, request, view):
        # First check basic gym access
        if not super().has_permission(request, view):
            return False

        # Check if gym has an organization
        if not request.gym.organization:
            return False

        request.organization = request.gym.organization
        return True


class OrganizationView(APIView):
    """View for retrieving and updating the current user's organization.

    Only exposes the organization that the user owns through their gym.
    GET /api/organizations/current/ - Retrieve organization details
    PATCH /api/organizations/current/ - Update organization details
    """

    permission_classes = [HasOrganizationAccess]
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)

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


class LocationViewSet(viewsets.ModelViewSet):
    """ViewSet for managing locations within the current organization."""

    queryset = Location.objects.all()
    serializer_class = LocationSerializer
    permission_classes = [HasOrganizationAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST, Role.TRAINER)
    write_roles = (Role.OWNER,)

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

        # Prevent deactivation of primary location if it's the only location
        if instance.is_primary:
            org = instance.organization
            other_locations = Location.objects.filter(
                organization=org,
                is_active=True
            ).exclude(pk=instance.pk).count()

            if other_locations == 0:
                # Last location - allow deactivation (soft delete)
                pass
            else:
                # Check if any other location is primary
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