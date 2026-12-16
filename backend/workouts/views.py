from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.tenancy import TenantModelViewSet

from .models import MemberWorkoutPlan, WorkoutPlan
from .serializers import MemberWorkoutPlanSerializer, WorkoutPlanSerializer

Role = GymMembership.Role


class WorkoutPlanViewSet(TenantModelViewSet):
    """Gym-wide templates. Archive (is_active=false) instead of deleting."""

    queryset = WorkoutPlan.objects.prefetch_related("items")
    serializer_class = WorkoutPlanSerializer
    read_roles = (Role.OWNER, Role.RECEPTIONIST, Role.TRAINER)
    write_roles = None
    write_perm = "build_workouts"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        flag = self.request.query_params.get("is_active")
        if flag in ("true", "false"):
            queryset = queryset.filter(is_active=(flag == "true"))
        return queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.action in ("list", "retrieve") and getattr(self.request, "gym", None):
            hide_names = self.request.membership.role == Role.TRAINER
            rows = (
                MemberWorkoutPlan.objects.filter(
                    gym=self.request.gym, is_active=True, source_plan__isnull=False
                )
                .order_by("-assigned_at")
                .values_list("source_plan_id", "member__full_name")
            )
            stats = {}
            for plan_id, name in rows:
                s = stats.setdefault(plan_id, {"count": 0, "names": []})
                s["count"] += 1
                if not hide_names and len(s["names"]) < 4:
                    s["names"].append(name)
            context["assign_stats"] = stats
        return context

    def perform_create(self, serializer):
        with transaction.atomic():
            serializer.save(gym=self.request.gym, created_by=self.request.user)

    def perform_update(self, serializer):
        with transaction.atomic():
            serializer.save()


class MemberWorkoutPlanViewSet(TenantModelViewSet):
    queryset = MemberWorkoutPlan.objects.select_related("member")
    serializer_class = MemberWorkoutPlanSerializer
    read_roles = (Role.OWNER, Role.RECEPTIONIST, Role.TRAINER)
    write_roles = None
    write_perm = "build_workouts"
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        membership = self.request.membership

        if membership.role == Role.TRAINER:
            queryset = queryset.filter(
                member__trainer_assignments__trainer=membership,
                member__trainer_assignments__is_active=True,
            ).distinct()

        member = params.get("member")
        if member and member.isdigit():
            queryset = queryset.filter(member_id=member)
        if params.get("is_active") in ("true", "false"):
            queryset = queryset.filter(is_active=params["is_active"] == "true")
        return queryset

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                MemberWorkoutPlan.objects.filter(
                    gym=self.request.gym,
                    member=serializer.validated_data["member"],
                    is_active=True,
                ).update(is_active=False, ended_at=timezone.now())
                serializer.save(gym=self.request.gym, assigned_by=self.request.user)
        except IntegrityError:
            raise ValidationError("Could not assign the plan. Please try again.")

    @action(detail=True, methods=["post"])
    def end(self, request, pk=None):
        plan = self.get_object()
        if not plan.is_active:
            raise ValidationError("This plan is already ended.")
        plan.is_active = False
        plan.ended_at = timezone.now()
        plan.save(update_fields=["is_active", "ended_at"])
        return Response(self.get_serializer(plan).data)