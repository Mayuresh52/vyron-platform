from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.tenancy import TenantModelViewSet

from .models import TrainerAssignment
from .serializers import TrainerAssignmentSerializer

Role = GymMembership.Role


class TrainerAssignmentViewSet(TenantModelViewSet):
    queryset = TrainerAssignment.objects.select_related("member", "trainer__user")
    serializer_class = TrainerAssignmentSerializer

    read_roles = (Role.OWNER, Role.RECEPTIONIST, Role.TRAINER)
    # Needs the "Manage plans and assign trainers" switch (owner always has it).
    write_perm = "manage_plans"
    perm_by_action = {"trainers": "manage_plans"}

    # No edit, no delete: unassign instead.
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        # A trainer only ever sees his own assignments.
        if self.request.membership.role == Role.TRAINER:
            queryset = queryset.filter(trainer=self.request.membership)

        if params.get("is_active") in ("true", "false"):
            queryset = queryset.filter(is_active=params["is_active"] == "true")
        if params.get("member"):
            queryset = queryset.filter(member_id=params["member"])
        if params.get("trainer"):
            queryset = queryset.filter(trainer_id=params["trainer"])
        return queryset

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save(
                    gym=self.request.gym, assigned_by=self.request.user
                )
        except IntegrityError:
            # Two people assigned the same member at the same moment.
            raise ValidationError("This member already has a trainer.")

    @action(detail=True, methods=["post"])
    def unassign(self, request, pk=None):
        assignment = self.get_object()
        if not assignment.is_active:
            raise ValidationError("This assignment is already ended.")
        assignment.is_active = False
        assignment.unassigned_at = timezone.now()
        assignment.save(update_fields=["is_active", "unassigned_at"])
        return Response(self.get_serializer(assignment).data)

    @action(detail=False, methods=["get"])
    def trainers(self, request):
        """Active trainers of this gym, for the 'assign trainer' dropdown."""
        if request.membership.role == Role.TRAINER:
            raise PermissionDenied()
        rows = GymMembership.objects.filter(
            gym=request.gym, role=Role.TRAINER, is_active=True
        ).select_related("user")
        return Response([{"id": m.id, "email": m.user.email} for m in rows])