from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from gyms.models import GymMembership
from organizations.models import OrganizationMember
from .models import OrganizationSport, Sport
from .serializers import OrganizationSportSerializer, SportSerializer
from .tenancy import HasOrganizationAccess


Role = GymMembership.Role


class SportViewSet(viewsets.ReadOnlyModelViewSet):
    """Public read-only sport catalog."""

    queryset = Sport.objects.filter(is_active=True).order_by("display_order", "name")
    serializer_class = SportSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class OrganizationSportViewSet(viewsets.ModelViewSet):
    """Org admin can attach/detach sports to their organization."""

    queryset = OrganizationSport.objects.select_related("sport").all()
    serializer_class = OrganizationSportSerializer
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

    def get_queryset(self):
        """Filter to current organization."""
        org = getattr(self.request, "organization", None)
        if org is None:
            return OrganizationSport.objects.none()
        return super().get_queryset().filter(organization=org)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["request"] = self.request
        return context

    def perform_create(self, serializer):
        """Stamp the organization from the authenticated user."""
        org = self.request.organization
        serializer.save(organization=org)

    def destroy(self, request, *args, **kwargs):
        """Handle primary sport removal logic."""
        instance = self.get_object()
        was_primary = instance.is_primary
        org = instance.organization
        instance.delete()

        # If we removed the primary sport, promote another if available
        if was_primary:
            next_sport = OrganizationSport.objects.filter(organization=org).order_by(
                "sport__display_order", "sport__name"
            ).first()
            if next_sport:
                next_sport.is_primary = True
                next_sport.save(update_fields=["is_primary"])

        return Response(status=status.HTTP_204_NO_CONTENT)