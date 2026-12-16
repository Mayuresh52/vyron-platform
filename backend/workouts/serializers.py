from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from gyms.models import GymMembership
from gyms.timeutils import gym_today
from members.models import Member
from trainers.models import TrainerAssignment

from .models import MemberWorkoutPlan, WorkoutPlan, WorkoutPlanItem


class WorkoutPlanItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkoutPlanItem
        fields = [
            "day", "day_title", "order", "exercise", "muscle", "sets", "reps",
            "rest_seconds", "superset", "notes",
        ]
        extra_kwargs = {
            "day": {"min_value": 1},
            "sets": {"min_value": 1},
            "rest_seconds": {"max_value": 3600},
        }


class WorkoutPlanSerializer(serializers.ModelSerializer):
    items = WorkoutPlanItemSerializer(many=True, required=False)
    assigned_count = serializers.SerializerMethodField()
    assigned_names = serializers.SerializerMethodField()

    class Meta:
        model = WorkoutPlan
        fields = [
            "id", "name", "goal", "difficulty", "notes", "is_active", "items",
            "assigned_count", "assigned_names", "created_at",
        ]
        read_only_fields = ["created_at"]

    def _stats(self, plan):
        return self.context.get("assign_stats", {}).get(plan.id, {"count": 0, "names": []})

    def get_assigned_count(self, plan):
        return self._stats(plan)["count"]

    def get_assigned_names(self, plan):
        return self._stats(plan)["names"]

    def validate_items(self, items):
        if len(items) > 100:
            raise serializers.ValidationError("A plan can have at most 100 exercises.")
        return items

    def _save_items(self, plan, items):
        WorkoutPlanItem.objects.bulk_create(
            [WorkoutPlanItem(plan=plan, **item) for item in items]
        )

    def create(self, validated_data):
        items = validated_data.pop("items", [])
        plan = WorkoutPlan.objects.create(**validated_data)
        self._save_items(plan, items)
        return plan

    def update(self, plan, validated_data):
        items = validated_data.pop("items", None)
        for field, value in validated_data.items():
            setattr(plan, field, value)
        plan.save()
        if items is not None:
            plan.items.all().delete()
            self._save_items(plan, items)
        return plan


class MemberWorkoutPlanSerializer(serializers.ModelSerializer):
    member = GymScopedPrimaryKeyField(queryset=Member.objects.filter(is_active=True))
    # Input only: which template to copy from.
    plan = GymScopedPrimaryKeyField(
        queryset=WorkoutPlan.objects.filter(is_active=True), write_only=True
    )
    member_name = serializers.CharField(source="member.full_name", read_only=True)

    class Meta:
        model = MemberWorkoutPlan
        fields = [
            "id", "member", "member_name", "plan", "source_plan", "name", "goal",
            "notes", "items", "start_date", "assigned_at", "ended_at", "is_active",
        ]
        read_only_fields = [
            "source_plan", "name", "goal", "notes", "items",
            "assigned_at", "ended_at", "is_active",
        ]
        extra_kwargs = {"start_date": {"required": False}}
        validators = []  # the view ends the old plan; the database rule still protects us

    def validate_member(self, member):
        membership = self.context["request"].membership
        if membership.role == GymMembership.Role.TRAINER:
            mine = TrainerAssignment.objects.filter(
                member=member, trainer=membership, is_active=True
            ).exists()
            if not mine:
                raise serializers.ValidationError("This is not one of your assigned members.")
        return member

    def create(self, validated_data):
        plan = validated_data.pop("plan")
        validated_data.setdefault("start_date", gym_today(self.context["request"].gym))
        snapshot = [
            {
                "day": i.day, "day_title": i.day_title, "order": i.order,
                "exercise": i.exercise, "muscle": i.muscle, "sets": i.sets,
                "reps": i.reps, "rest_seconds": i.rest_seconds,
                "superset": i.superset, "notes": i.notes,
            }
            for i in plan.items.all()
        ]
        return MemberWorkoutPlan.objects.create(
            source_plan=plan, name=plan.name, goal=plan.goal,
            notes=plan.notes, items=snapshot, **validated_data,
        )