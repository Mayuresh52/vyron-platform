from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.pagination import StandardPagination
from gyms.tenancy import TenantModelViewSet
from gyms.timeutils import gym_today
from loyalty.services import refund_coupon, reverse_plan_bonus_if_unpaid
from notifications.services import notify_owner

from .models import MemberSubscription, MembershipPlan
from .serializers import MembershipPlanSerializer, SubscriptionSerializer

Role = GymMembership.Role


def describe_changes(old, plan):
    """What actually changed, in words. Empty list means nothing changed."""
    parts = []
    if old["name"] != plan.name:
        parts.append(f'name "{old["name"]}" \u2192 "{plan.name}"')
    if old["duration_days"] != plan.duration_days:
        parts.append(f'duration {old["duration_days"]} \u2192 {plan.duration_days} days')
    if Decimal(str(old["price"])) != Decimal(str(plan.price)):
        parts.append(
            f'price \u20b9{Decimal(str(old["price"])):.2f} \u2192 \u20b9{Decimal(str(plan.price)):.2f}'
        )
    if old["is_active"] != plan.is_active:
        parts.append("activated" if plan.is_active else "deactivated")
    return parts


class MembershipPlanViewSet(TenantModelViewSet):
    queryset = MembershipPlan.objects.all()
    serializer_class = MembershipPlanSerializer
    read_perm = ("manage_plans", "add_members", "collect_payments")
    write_perm = "manage_plans"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        today = gym_today(self.request.gym)
        return (
            super()
            .get_queryset()
            .annotate(
                active_subscribers=Count(
                    "subscriptions",
                    filter=Q(
                        subscriptions__is_cancelled=False,
                        subscriptions__start_date__lte=today,
                        subscriptions__end_date__gte=today,
                    ),
                    distinct=True,
                ),
                total_purchases=Count(
                    "subscriptions",
                    filter=Q(subscriptions__is_cancelled=False),
                    distinct=True,
                ),
            )
        )

    def _who(self):
        user = self.request.user
        return f"{user.full_name or user.email} (receptionist)"

    def perform_create(self, serializer):
        with transaction.atomic():
            plan = serializer.save(gym=self.request.gym)
            if self.request.membership.role == Role.RECEPTIONIST:
                notify_owner(
                    self.request.gym,
                    self.request.user,
                    "plan_created",
                    f'{self._who()} created plan "{plan.name}": '
                    f"{plan.duration_days} days, \u20b9{Decimal(str(plan.price)):.2f}",
                )

    def perform_update(self, serializer):
        old = {
            field: getattr(serializer.instance, field)
            for field in ("name", "duration_days", "price", "is_active")
        }
        with transaction.atomic():
            plan = serializer.save()
            if self.request.membership.role == Role.RECEPTIONIST:
                parts = describe_changes(old, plan)
                if parts:
                    notify_owner(
                        self.request.gym,
                        self.request.user,
                        "plan_updated",
                        f'{self._who()} edited plan "{plan.name}": ' + ", ".join(parts),
                    )


class SubscriptionViewSet(TenantModelViewSet):
    queryset = MemberSubscription.objects.select_related("member", "plan")
    serializer_class = SubscriptionSerializer
    pagination_class = StandardPagination
    read_perm = ("add_members", "manage_plans", "view_payments", "collect_payments")
    write_perm = "add_members"
    perm_by_action = {"cancel": "void_payments"}
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        member = params.get("member")
        if member and member.isdigit():
            queryset = queryset.filter(member_id=member)

        wanted = params.get("status")
        if wanted:
            today = gym_today(self.request.gym)
            live = queryset.filter(is_cancelled=False)
            if wanted == "cancelled":
                queryset = queryset.filter(is_cancelled=True)
            elif wanted == "active":
                queryset = live.filter(start_date__lte=today, end_date__gte=today)
            elif wanted == "upcoming":
                queryset = live.filter(start_date__gt=today)
            elif wanted == "expired":
                queryset = live.filter(end_date__lt=today)
        return queryset

    def perform_create(self, serializer):
        serializer.save(gym=self.request.gym, created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        subscription = self.get_object()
        if subscription.is_cancelled:
            return Response(
                {"detail": "This subscription is already cancelled."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        subscription.is_cancelled = True
        with transaction.atomic():
            subscription.save(update_fields=["is_cancelled"])
            reverse_plan_bonus_if_unpaid(subscription)
            refund_coupon(subscription)
        return Response(self.get_serializer(subscription).data)