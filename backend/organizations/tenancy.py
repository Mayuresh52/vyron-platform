"""Context resolution and permission classes for multi-organization access."""

from rest_framework import exceptions
from rest_framework.permissions import SAFE_METHODS, BasePermission

from gyms.models import Gym, GymMembership
from .models import Organization, OrganizationMember


class PermissionDenied(exceptions.PermissionDenied):
    """Custom permission denied with detail message."""
    pass


def resolve_active_organization(request):
    """
    Resolve the active organization for the request.

    Priority:
    1. X-Organization-ID header (explicit switch)
    2. Fallback to gym.organization if HasGymAccess already resolved a gym
    3. Fallback to user's first active OrganizationMember
    """
    user = request.user
    if not user.is_authenticated:
        return None

    # Check for explicit X-Organization-ID header
    org_id = request.headers.get("X-Organization-ID")
    if org_id:
        try:
            org_id = int(org_id)
        except (ValueError, TypeError):
            raise PermissionDenied("Invalid X-Organization-ID header.")

        org_member = OrganizationMember.objects.select_related(
            "organization", "default_location"
        ).filter(
            user=user,
            organization_id=org_id,
            is_active=True,
            organization__is_active=True
        ).first()

        if not org_member:
            raise PermissionDenied("You do not have access to this organization.")

        return org_member

    # Fallback: check if HasGymAccess already set request.gym
    if hasattr(request, "gym") and request.gym and request.gym.organization:
        org = request.gym.organization
        org_member = OrganizationMember.objects.select_related(
            "organization", "default_location"
        ).filter(
            user=user,
            organization=org,
            is_active=True,
            organization__is_active=True
        ).first()
        if org_member:
            return org_member

    # Final fallback: user's first active OrganizationMember
    org_member = OrganizationMember.objects.select_related(
        "organization", "default_location"
    ).filter(
        user=user,
        is_active=True,
        organization__is_active=True
    ).order_by("joined_at", "id").first()

    return org_member


class HasOrganizationAccess(BasePermission):
    """
    Permission for organization-level access.

    Resolves organization via X-Organization-ID header or fallback logic.
    Attaches request.organization and request.org_membership.
    Enforces read_roles / write_roles from view class.
    Falls back to GymMembership for backward compatibility when no OrganizationMember exists.
    """

    message = "You do not have access to this organization."

    # Map GymMembership roles to OrganizationMember roles for fallback
    GYM_TO_ORG_ROLE_MAP = {
        GymMembership.Role.OWNER: "owner",
        GymMembership.Role.RECEPTIONIST: "receptionist",
        GymMembership.Role.TRAINER: "trainer",
    }

    def has_permission(self, request, view):
        user = request.user
        if not user.is_authenticated:
            return False

        try:
            org_member = resolve_active_organization(request)
        except PermissionDenied as e:
            self.message = str(e)
            return False

        if org_member:
            # OrganizationMember found - use it
            effective_role = org_member.role

            # Check role permissions
            attr = "read_roles" if request.method in SAFE_METHODS else "write_roles"
            allowed = getattr(view, attr, None)
            if allowed is not None and effective_role not in allowed:
                return False

            request.organization = org_member.organization
            request.org_membership = org_member
            return True

        # No OrganizationMember found - try GymMembership fallback
        # First, determine which organization to check
        org = None

        # Priority 1: X-Organization-ID header was provided but no OrganizationMember
        # (this case already raised PermissionDenied in resolve_active_organization)

        # Priority 2: Check if HasGymAccess already set request.gym
        if hasattr(request, "gym") and request.gym and request.gym.organization:
            org = request.gym.organization

        # Priority 3: Find user's active GymMembership and get the gym's organization
        if not org:
            gym_membership = GymMembership.objects.filter(
                user=user,
                is_active=True,
                gym__is_active=True
            ).select_related("gym__organization").first()
            if gym_membership and gym_membership.gym.organization:
                org = gym_membership.gym.organization

        # Priority 4: Check if user owns an organization directly
        if not org:
            org = Organization.objects.filter(
                owner=user,
                is_active=True
            ).first()

        if not org:
            return False

        # Now check for GymMembership in this organization
        gym_membership = GymMembership.objects.filter(
            user=user,
            gym__organization=org,
            is_active=True,
            gym__is_active=True
        ).select_related("gym").first()

        if not gym_membership:
            return False

        effective_role = self.GYM_TO_ORG_ROLE_MAP.get(gym_membership.role)
        if not effective_role:
            return False

        # Check role permissions
        attr = "read_roles" if request.method in SAFE_METHODS else "write_roles"
        allowed = getattr(view, attr, None)
        if allowed is not None and effective_role not in allowed:
            return False

        request.organization = org
        request.org_membership = type('OrgMembership', (), {
            'role': effective_role,
            'organization': org,
            'user': user,
        })()
        return True