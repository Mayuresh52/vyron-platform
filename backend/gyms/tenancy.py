from django.db import models
from rest_framework import viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .access import role_has
from .models import GymMembership


class TenantOwnedModel(models.Model):
    """Base class for every table that belongs to exactly one gym."""

    # PROTECT: deleting a gym must never silently delete its business data.
    gym = models.ForeignKey("gyms.Gym", on_delete=models.PROTECT)

    class Meta:
        abstract = True


class HasGymAccess(BasePermission):
    """Logged in + active membership in an active gym + allowed role.

    On success it sets request.membership and request.gym from the SERVER's
    own records. Nothing from the request body or URL chooses the gym.
    Views may set read_roles / write_roles (None means any role).
    """

    message = "You do not have access to this gym."

    def has_permission(self, request, view):
        user = request.user
        if not user.is_authenticated:
            return False

        membership = (
            GymMembership.objects.filter(
                user=user, is_active=True, gym__is_active=True
            )
            .select_related("gym")
            .first()
        )
        if membership is None:
            return False

        attr = "read_roles" if request.method in SAFE_METHODS else "write_roles"
        allowed = getattr(view, attr, None)
        if allowed is not None and membership.role not in allowed:
            return False

        # Optional finer check: a named switch (or several; any one is enough)
        # that the owner can change in Settings. A switch set for one action
        # (perm_by_action) wins over the read/write switch.
        perm_attr = "read_perm" if request.method in SAFE_METHODS else "write_perm"
        perm = getattr(view, perm_attr, None)
        by_action = getattr(view, "perm_by_action", None) or {}
        action = getattr(view, "action", None)
        if action in by_action:
            perm = by_action[action]
        if perm:
            keys = (perm,) if isinstance(perm, str) else tuple(perm)
            if not any(role_has(membership.gym, membership.role, k) for k in keys):
                return False

        request.membership = membership
        request.gym = membership.gym
        return True


class TenantModelViewSet(viewsets.ModelViewSet):
    """Base for every gym-owned API. Filters and stamps by request.gym."""

    permission_classes = [HasGymAccess]

    def get_queryset(self):
        return super().get_queryset().filter(gym=self.request.gym)

    def perform_create(self, serializer):
        serializer.save(gym=self.request.gym)
