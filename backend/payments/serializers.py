from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription

from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    member = GymScopedPrimaryKeyField(queryset=Member.objects.all())
    subscription = GymScopedPrimaryKeyField(
        queryset=MemberSubscription.objects.all(), required=False, allow_null=True
    )
    member_name = serializers.CharField(source="member.full_name", read_only=True)
    receipt_number = serializers.SerializerMethodField()
    receipt_token = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "member",
            "member_name",
            "subscription",
            "amount",
            "method",
            "paid_on",
            "reference",
            "notes",
            "is_void",
            "void_reason",
            "voided_at",
            "created_at",
            "receipt_number",
            "receipt_token",
        ]
        read_only_fields = ["is_void", "void_reason", "voided_at", "created_at"]
        extra_kwargs = {"paid_on": {"required": False}}

    def validate(self, attrs):
        gym = self.context["request"].gym
        today = gym_today(gym)

        member = attrs["member"]
        subscription = attrs.get("subscription")
        if subscription:
            if subscription.member_id != member.id:
                raise serializers.ValidationError(
                    {"subscription": "This subscription belongs to a different member."}
                )
            if subscription.is_cancelled:
                raise serializers.ValidationError(
                    {"subscription": "Cannot record a payment against a cancelled subscription."}
                )

            already = subscription.payments.filter(is_void=False).aggregate(
                total=Sum("amount")
            )["total"] or Decimal("0.00")
            due = subscription.price - already
            if due <= 0:
                raise serializers.ValidationError(
                    {"amount": "This plan is already fully paid."}
                )
            if attrs["amount"] > due:
                raise serializers.ValidationError(
                    {"amount": f"Amount is more than the \u20b9{due} still due on this plan."}
                )

        paid_on = attrs.get("paid_on") or today
        if paid_on > today:
            raise serializers.ValidationError(
                {"paid_on": "Payment date cannot be in the future."}
            )
        attrs["paid_on"] = paid_on
        return attrs

    def create(self, validated_data):
        subscription = validated_data.get("subscription")
        if not subscription:
            return super().create(validated_data)

        with transaction.atomic():
            locked_sub = MemberSubscription.objects.select_for_update().get(
                pk=subscription.pk
            )
            if locked_sub.is_cancelled:
                raise serializers.ValidationError(
                    {"subscription": "Cannot record a payment against a cancelled subscription."}
                )
            already = locked_sub.payments.filter(is_void=False).aggregate(
                total=Sum("amount")
            )["total"] or Decimal("0.00")
            due = locked_sub.price - already
            if due <= 0:
                raise serializers.ValidationError(
                    {"amount": "This plan is already fully paid."}
                )
            if validated_data["amount"] > due:
                raise serializers.ValidationError(
                    {"amount": f"Amount is more than the \u20b9{due} still due on this plan."}
                )
            return super().create(validated_data)

    def get_receipt_number(self, obj):
        receipt = getattr(obj, "receipt", None)
        return receipt.code if receipt else None

    def get_receipt_token(self, obj):
        receipt = getattr(obj, "receipt", None)
        return receipt.token if receipt else None