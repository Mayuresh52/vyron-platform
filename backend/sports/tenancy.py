"""Tenant isolation for sports - organization-scoped access."""

from rest_framework import exceptions
from rest_framework.permissions import SAFE_METHODS, BasePermission

from organizations.models import Organization, OrganizationMember


class PermissionDenied(exceptions.PermissionDenied):
    """Custom permission denied with detail message."""
    pass


def resolve_organization_from_request(request, view=None):
    """
    Resolve the active organization for the request.

    Priority:
    1. org_id from URL kwargs (view.kwargs or parser_context)
    2. X-Organization-ID header (explicit switch)
    3. Fallback to user's first active OrganizationMember
    """
    user = request.user
    if not user.is_authenticated:
        return None

    org_id = None
    if view is not None and getattr(view, "kwargs", None):
        org_id = view.kwargs.get("org_id")
    if not org_id and getattr(request, "parser_context", None):
        org_id = request.parser_context.get("kwargs", {}).get("org_id")

    if org_id:
        try:
            org_id = int(org_id)
        except (ValueError, TypeError):
            raise PermissionDenied("Invalid organization ID.")

        org_member = OrganizationMember.objects.select_related(
            "organization", "default_location"
        ).filter(
            user=user,
            organization_id=org_id,
            is_active=True,
            organization__is_active=True,
        ).first()

        if not org_member:
            # Also allow Organization.owner even if OrganizationMember row wasn't created via signal
            org = Organization.objects.filter(id=org_id, owner=user, is_active=True).first()
            if org:
                org_member, _ = OrganizationMember.objects.get_or_create(
                    organization=org,
                    user=user,
                    defaults={"role": OrganizationMember.Role.OWNER, "is_active": True},
                )
            else:
                raise PermissionDenied("You do not have access to this organization.")

        return org_member

    # Check for explicit X-Organization-ID header
    header_org_id = request.headers.get("X-Organization-ID")
    if header_org_id:
        try:
            header_org_id = int(header_org_id)
        except (ValueError, TypeError):
            raise PermissionDenied("Invalid X-Organization-ID header.")

        org_member = OrganizationMember.objects.select_related(
            "organization", "default_location"
        ).filter(
            user=user,
            organization_id=header_org_id,
            is_active=True,
            organization__is_active=True,
        ).first()

        if not org_member:
            raise PermissionDenied("You do not have access to this organization.")

        return org_member

    # Final fallback: user's first active OrganizationMember
    return OrganizationMember.objects.select_related(
        "organization", "default_location"
    ).filter(
        user=user,
        is_active=True,
        organization__is_active=True,
    ).order_by("joined_at", "id").first()


class HasOrganizationAccess(BasePermission):
    """
    Permission for organization-level access.

    Resolves organization via URL org_id, X-Organization-ID header, or fallback logic.
    Attaches request.organization and request.org_membership.
    Enforces read_roles / write_roles from view class.
    """

    message = "You do not have access to this organization."

    def has_permission(self, request, view):
        user = request.user
        if not user.is_authenticated:
            return False

        try:
            org_member = resolve_organization_from_request(request, view=view)
        except PermissionDenied as e:
            self.message = str(e)
            return False

        if org_member:
            effective_role = org_member.role

            attr = "read_roles" if request.method in SAFE_METHODS else "write_roles"
            allowed = getattr(view, attr, None)
            if allowed is not None and effective_role not in allowed:
                return False

            request.organization = org_member.organization
            request.org_membership = org_member
            return True

        return False