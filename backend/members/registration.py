from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from rest_framework import serializers

from gyms.fields import GymScopedPrimaryKeyField
from gyms.timeutils import gym_today
from loyalty.services import credit_plan_bonus_if_paid
from memberships.models import MemberSubscription, MembershipPlan
from memberships.serializers import START_DAYS_AHEAD, START_DAYS_BACK
from payments.models import Payment

from .models import Member
from .serializers import MemberSerializer


class PaymentInputSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    method = serializers.ChoiceField(choices=Payment.Method.choices)
    paid_on = serializers.DateField(required=False)
    reference = serializers.CharField(max_length=100, allow_blank=True, default="")
    notes = serializers.CharField(max_length=255, allow_blank=True, default="")


class MemberRegistrationSerializer(serializers.Serializer):
    member = MemberSerializer()
    plan = GymScopedPrimaryKeyField(queryset=MembershipPlan.objects.all())
    start_date = serializers.DateField(required=False)
    payment = PaymentInputSerializer(required=False, allow_null=True)

    def validate(self, attrs):
        gym = self.context["request"].gym
        today = gym_today(gym)

        plan = attrs["plan"]
        if not plan.is_active:
            raise serializers.ValidationError({"plan": "This plan is no longer on sale."})

        start = attrs.get("start_date")
        if start is not None:
            earliest = today - timedelta(days=START_DAYS_BACK)
            latest = today + timedelta(days=START_DAYS_AHEAD)
            if not earliest <= start <= latest:
                raise serializers.ValidationError(
                    {
                        "start_date": (
                            f"Start date must be within {START_DAYS_BACK} days in the "
                            f"past and {START_DAYS_AHEAD} days ahead."
                        )
                    }
                )
        start = start or today
        attrs["start_date"] = start
        attrs["end_date"] = start + timedelta(days=plan.duration_days - 1)  # inclusive

        payment = attrs.get("payment")
        if payment:
            if payment["amount"] > plan.price:
                raise serializers.ValidationError(
                    {"payment": {"amount": [f"Amount is more than the plan price (\u20b9{plan.price})."]}}
                )
            paid_on = payment.get("paid_on") or today
            if paid_on > today:
                raise serializers.ValidationError(
                    {"payment": {"paid_on": ["Payment date cannot be in the future."]}}
                )
            payment["paid_on"] = paid_on
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return self._create_all(validated_data)
        except IntegrityError:
            raise serializers.ValidationError(
                {"member": {"phone": ["A member with this phone number already exists in your gym."]}}
            )

    def _create_all(self, validated_data):
        request = self.context["request"]
        gym, user = request.gym, request.user

        member_data = dict(validated_data["member"])
        member_data.pop("is_active", None)
        member = Member.objects.create(gym=gym, created_by=user, **member_data)

        plan = validated_data["plan"]
        subscription = MemberSubscription.objects.create(
            gym=gym,
            member=member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            bonus_cp=plan.bonus_cp,
            start_date=validated_data["start_date"],
            end_date=validated_data["end_date"],
            created_by=user,
        )

        payment = None
        payment_data = validated_data.get("payment")
        if payment_data:
            payment = Payment.objects.create(
                gym=gym,
                member=member,
                subscription=subscription,
                received_by=user,
                **payment_data,
            )
        elif subscription.price == 0 and subscription.bonus_cp > 0:
            credit_plan_bonus_if_paid(subscription)

        member.refresh_from_db(fields=["cp_balance"])
        return {"member": member, "subscription": subscription, "payment": payment}