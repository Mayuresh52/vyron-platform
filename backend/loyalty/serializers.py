from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from gyms.timeutils import gym_today
from memberships.models import MembershipPlan

from .models import LoyaltyConfig, RewardTier


class LoyaltyConfigSerializer(serializers.ModelSerializer):
    promo_active_now = serializers.SerializerMethodField()
    checkin_cp_today = serializers.SerializerMethodField()

    class Meta:
        model = LoyaltyConfig
        fields = [
            "is_enabled",
            "base_cp_per_checkin",
            "promo_is_active",
            "promo_title",
            "promo_cp_per_checkin",
            "promo_start_date",
            "promo_end_date",
            "promo_active_now",
            "checkin_cp_today",
        ]
        extra_kwargs = {
            "base_cp_per_checkin": {"min_value": 1, "max_value": 10000},
            "promo_cp_per_checkin": {"min_value": 1, "max_value": 10000},
        }

    def _today_cp(self, obj):
        today = gym_today(self.context["request"].gym)
        return obj.effective_checkin_cp(today)

    def get_promo_active_now(self, obj):
        return self._today_cp(obj)[1] is not None

    def get_checkin_cp_today(self, obj):
        return self._today_cp(obj)[0]

    def validate(self, attrs):
        def value(name):
            if name in attrs:
                return attrs[name]
            return getattr(self.instance, name)

        errors = {}
        promo_cp = value("promo_cp_per_checkin")
        if value("promo_is_active") and (promo_cp is None or promo_cp <= 0):
            errors["promo_cp_per_checkin"] = "Enter the CP (at least 1) to give during the offer."
        start, end = value("promo_start_date"), value("promo_end_date")
        if start and end and end < start:
            errors["promo_end_date"] = "The end date must be on or after the start date."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class RewardTierSerializer(serializers.ModelSerializer):
    applicable_plans = GymScopedPrimaryKeyField(
        queryset=MembershipPlan.objects.all(), many=True, required=False
    )

    class Meta:
        model = RewardTier
        fields = [
            "id",
            "name",
            "reward_type",
            "cp_required",
            "discount_percent",
            "max_discount_amount",
            "applicable_plans",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["reward_type", "created_at"]

    def validate_discount_percent(self, value):
        if value <= 0:
            raise serializers.ValidationError("The discount must be more than 0%.")
        return value

    def validate_max_discount_amount(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError("Maximum discount amount must be greater than 0.")
        return value