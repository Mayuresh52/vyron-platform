from django.conf import settings
from django.db import models
from django.db.models import Q

from gyms.tenancy import TenantOwnedModel


class WorkoutPlan(TenantOwnedModel):
    """A reusable template, e.g. 'Beginner Fat Loss'. Gym-wide."""

    name = models.CharField(max_length=120)
    goal = models.CharField(max_length=120, blank=True)
    difficulty = models.CharField(max_length=20, blank=True)  # Beginner / Intermediate / Advanced
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)  # archive instead of delete
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class WorkoutPlanItem(models.Model):
    """One exercise line inside a template."""

    plan = models.ForeignKey(
        WorkoutPlan, on_delete=models.CASCADE, related_name="items"
    )
    day = models.PositiveSmallIntegerField(default=1)  # Day 1, Day 2, ...
    day_title = models.CharField(max_length=60, blank=True)  # "Chest & Triceps"
    order = models.PositiveSmallIntegerField(default=0)
    exercise = models.CharField(max_length=120)
    muscle = models.CharField(max_length=30, blank=True)
    sets = models.PositiveSmallIntegerField(default=3)
    reps = models.CharField(max_length=20, default="10")  # "10" or "8-12"
    rest_seconds = models.PositiveSmallIntegerField(default=60)
    # Exercises of one day that share this number are a superset.
    superset = models.PositiveSmallIntegerField(null=True, blank=True)
    notes = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["day", "order", "id"]


class MemberWorkoutPlan(TenantOwnedModel):
    """A plan given to one member. Contents are COPIED at assignment time."""

    member = models.ForeignKey(
        "members.Member", on_delete=models.PROTECT, related_name="workout_plans"
    )
    source_plan = models.ForeignKey(
        WorkoutPlan, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    name = models.CharField(max_length=120)
    goal = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    items = models.JSONField(default=list)  # snapshot of the exercises
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    start_date = models.DateField()
    assigned_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["member"],
                condition=Q(is_active=True),
                name="one_active_workout_plan_per_member",
            ),
        ]
        indexes = [models.Index(fields=["gym", "member", "is_active"])]