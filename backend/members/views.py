from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import DecimalField, Exists, F, Max, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.filters import SearchFilter
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.tenancy import TenantModelViewSet
from gyms.timeutils import gym_today
from loyalty.services import coupon_preview, plan_bonus_credited, spend_coupon_cp
from memberships.models import MemberSubscription
from memberships.serializers import SubscriptionSerializer
from payments.models import Payment
from payments.serializers import PaymentSerializer

from .activity import MemberActivityMixin
from .birthdays import born_today
from .models import Member
from .registration import MemberRegistrationSerializer
from .serializers import MemberSerializer, MemberClaimSerializer


class ClaimPermission:
    """Allow any authenticated user to claim their member profile."""

    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated


class MemberProfileSerializer(serializers.ModelSerializer):
    """Serializer for member profiles in my-profiles list."""

    gym_name = serializers.CharField(source="gym.name", read_only=True)
    organization_id = serializers.IntegerField(source="gym.organization.id", read_only=True, allow_null=True)
    organization_name = serializers.CharField(source="gym.organization.name", read_only=True, allow_null=True)
    active_subscription = serializers.SerializerMethodField()

    class Meta:
        model = Member
        fields = [
            "id",
            "full_name",
            "phone",
            "email",
            "gym_name",
            "organization_id",
            "organization_name",
            "cp_balance",
            "qr_token",
            "public_token",
            "is_active",
            "active_subscription",
        ]

    def get_active_subscription(self, obj):
        from memberships.models import MemberSubscription
        from gyms.timeutils import gym_today

        today = gym_today(obj.gym)
        sub = obj.subscriptions.filter(is_cancelled=False).order_by("-end_date").first()
        if not sub:
            return None
        if sub.start_date <= today <= sub.end_date:
            state = "active"
        elif sub.start_date > today:
            state = "upcoming"
        else:
            state = "expired"
        return {
            "plan_name": sub.plan_name,
            "start_date": sub.start_date.isoformat(),
            "end_date": sub.end_date.isoformat(),
            "days_left": (sub.end_date - today).days,
            "status": state,
        }


Role = GymMembership.Role


class MemberPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


class MemberViewSet(MemberActivityMixin, TenantModelViewSet):
    queryset = Member.objects.all()
    serializer_class = MemberSerializer
    pagination_class = MemberPagination
    filter_backends = [SearchFilter]
    search_fields = ["full_name", "phone", "email"]

    read_roles = (Role.OWNER, Role.RECEPTIONIST, Role.TRAINER)
    write_perm = "add_members"

    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset().prefetch_related("subscriptions__payments")

        if self.request.membership.role == Role.TRAINER:
            queryset = queryset.filter(
                trainer_assignments__trainer=self.request.membership,
                trainer_assignments__is_active=True,
            ).distinct()

        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            queryset = queryset.filter(is_active=(is_active == "true"))

        queryset = self.filter_by_status(queryset)
        queryset = born_today(self.filter_by_dues(queryset), self.request)
        queryset = self.apply_sort(queryset)

        return queryset

    def filter_by_status(self, queryset, wanted=None):
        """?status=active|expiring|expired|no_plan, decided on the server so it covers every page."""
        if wanted is None:
            wanted = self.request.query_params.get("status")
        if wanted not in ("active", "upcoming", "expiring", "expired", "no_plan"):
            return queryset
        today = gym_today(self.request.gym)
        live = MemberSubscription.objects.filter(member=OuterRef("pk"), is_cancelled=False)
        queryset = queryset.annotate(
            latest_end=Max("subscriptions__end_date", filter=Q(subscriptions__is_cancelled=False)),
            has_active=Exists(live.filter(start_date__lte=today, end_date__gte=today)),
        )
        if wanted == "active":
            return queryset.filter(has_active=True)
        if wanted == "expiring":
            return queryset.filter(
                latest_end__gte=today, latest_end__lte=today + timedelta(days=7)
            )
        if wanted == "upcoming":
            return queryset.filter(has_active=False).filter(
                Exists(live.filter(start_date__gt=today))
            )
        if wanted == "expired":
            return queryset.filter(latest_end__lt=today)
        return queryset.filter(latest_end__isnull=True)

    def filter_by_dues(self, queryset, force=False):
        """?has_dues=true: members with an unpaid balance. Ignored for trainers."""
        if not force and self.request.query_params.get("has_dues") != "true":
            return queryset
        if self.request.membership.role == Role.TRAINER:
            return queryset
        paid = Coalesce(
            Sum("payments__amount", filter=Q(payments__is_void=False)),
            Value(Decimal("0.00")),
            output_field=DecimalField(max_digits=12, decimal_places=2),
        )
        unpaid = (
            MemberSubscription.objects.filter(member=OuterRef("pk"), is_cancelled=False)
            .annotate(paid_amount=paid)
            .filter(price__gt=F("paid_amount"))
            .order_by()
        )
        return queryset.filter(Exists(unpaid))

    @action(detail=False, methods=["get"], url_path="counts")
    def counts(self, request):
        """Numbers shown inside the filter pills on the Members page."""
        base = super().get_queryset()
        if request.membership.role == Role.TRAINER:
            base = base.filter(
                trainer_assignments__trainer=request.membership,
                trainer_assignments__is_active=True,
            ).distinct()
        active = base.filter(is_active=True)
        data = {
            "all": active.count(),
            "birthday": born_today(active, request, True).count(),
            "active": self.filter_by_status(active, "active").count(),
            "expiring": self.filter_by_status(active, "expiring").count(),
            "expired": self.filter_by_status(active, "expired").count(),
            "upcoming": self.filter_by_status(active, "upcoming").count(),
            "no_plan": self.filter_by_status(active, "no_plan").count(),
            "deactivated": base.filter(is_active=False).count(),
        }
        if request.membership.role != Role.TRAINER:
            data["dues"] = self.filter_by_dues(active, True).count()
        return Response(data)

    def apply_sort(self, queryset):
        """?sort=expires|-expires|dues|-dues, decided on the server so it covers every page."""
        wanted = self.request.query_params.get("sort", "")
        if wanted in ("expires", "-expires"):
            end = Max("subscriptions__end_date", filter=Q(subscriptions__is_cancelled=False))
            queryset = queryset.annotate(sort_end=end)
            order = (
                F("sort_end").asc(nulls_last=True)
                if wanted == "expires"
                else F("sort_end").desc(nulls_last=True)
            )
            return queryset.order_by(order, "full_name")
        if wanted in ("dues", "-dues") and self.request.membership.role != Role.TRAINER:
            money = DecimalField(max_digits=12, decimal_places=2)
            paid = Coalesce(
                Subquery(
                    Payment.objects.filter(subscription=OuterRef("pk"), is_void=False)
                    .order_by()
                    .values("subscription")
                    .annotate(t=Sum("amount"))
                    .values("t")
                ),
                Value(Decimal("0.00")),
                output_field=money,
            )
            owed = (
                MemberSubscription.objects.filter(member=OuterRef("pk"), is_cancelled=False)
                .annotate(paid_amount=paid)
                .annotate(due=F("price") - F("paid_amount"))
                .filter(due__gt=0)
                .order_by()
                .values("member")
                .annotate(total=Sum("due"))
                .values("total")
            )
            queryset = queryset.annotate(
                due_total=Coalesce(Subquery(owed), Value(Decimal("0.00")), output_field=money)
            )
            return queryset.order_by(
                "-due_total" if wanted == "-dues" else "due_total", "full_name"
            )
        return queryset.order_by("full_name", "id")

    def perform_create(self, serializer):
        serializer.save(gym=self.request.gym, created_by=self.request.user)

    @action(detail=False, methods=["post"], url_path="register")
    def register(self, request):
        """Front-desk flow: member + subscription + optional payment, atomically."""
        context = self.get_serializer_context()

        serializer = MemberRegistrationSerializer(
            data=request.data,
            context=context,
        )
        serializer.is_valid(raise_exception=True)
        result = serializer.save()

        payment = result["payment"]

        return Response(
            {
                "member": MemberSerializer(
                    result["member"],
                    context=context,
                ).data,
                "subscription": SubscriptionSerializer(
                    result["subscription"],
                    context=context,
                ).data,
                "payment": (
                    PaymentSerializer(payment, context=context).data
                    if payment else None
                ),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False, methods=["post"], url_path="claim",
        permission_classes=[IsAuthenticated]
    )
    def claim(self, request):
        """Self-service claim: link member profile to authenticated user via public_token."""
        serializer = MemberClaimSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        member = serializer.validated_data["public_token"]

        # Link member to user
        member.user = request.user
        member.save(update_fields=["user"])

        # Ensure OrganizationMember exists with role "member" (but don't downgrade existing higher roles)
        from organizations.models import OrganizationMember
        org = member.gym.organization
        if org:
            existing = OrganizationMember.objects.filter(
                organization=org,
                user=request.user
            ).first()

            if existing:
                # Don't downgrade existing higher roles
                if existing.role not in ["owner", "admin", "trainer", "receptionist", "coach"]:
                    existing.role = "member"
                    existing.is_active = True
                    existing.save(update_fields=["role", "is_active"])
            else:
                OrganizationMember.objects.create(
                    organization=org,
                    user=request.user,
                    role="member",
                    is_active=True,
                )

        return Response(
            {
                "detail": "Member profile claimed successfully.",
                "member_id": member.id,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="my-profiles", permission_classes=[IsAuthenticated])
    def my_profiles(self, request):
        """Return all member profiles linked to the authenticated user across all gyms."""
        members = Member.objects.filter(
            user=request.user,
            is_active=True
        ).select_related(
            "gym", "gym__organization"
        ).order_by("-created_at")

        serializer = MemberProfileSerializer(members, many=True, context={"request": request})
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def renew(self, request, pk=None):
        """Sell a new plan to an existing member, with an optional payment and CP coupon."""
        member = self.get_object()
        data = request.data

        if not isinstance(data, dict):
            raise ValidationError("Send a JSON object.")

        payment_data = data.get("payment")
        if payment_data is not None and not isinstance(payment_data, dict):
            raise ValidationError({"payment": "Must be an object."})

        context = self.get_serializer_context()

        with transaction.atomic():
            member = Member.objects.select_for_update().get(pk=member.pk)

            subscription_input = {
                "member": member.id,
                "plan": data.get("plan"),
            }
            if data.get("start_date"):
                subscription_input["start_date"] = data["start_date"]

            sub_serializer = SubscriptionSerializer(
                data=subscription_input,
                context=context,
            )
            sub_serializer.is_valid(raise_exception=True)

            tier = None
            extra = {}
            if data.get("reward_tier"):
                list_price = sub_serializer.validated_data["price"]
                tier, discount = coupon_preview(
                    gym=request.gym,
                    member=member,
                    plan=sub_serializer.validated_data["plan"],
                    tier_id=data["reward_tier"],
                    price=list_price,
                )
                extra = {
                    "price": list_price - discount,
                    "loyalty_discount": discount,
                    "loyalty_cp_spent": tier.cp_required,
                }

            subscription = sub_serializer.save(
                gym=request.gym,
                created_by=request.user,
                **extra,
            )

            if tier:
                spend_coupon_cp(subscription, tier)

            payment = None
            if payment_data:
                pay_serializer = PaymentSerializer(
                    data={
                        **payment_data,
                        "member": member.id,
                        "subscription": subscription.id,
                    },
                    context=context,
                )
                pay_serializer.is_valid(raise_exception=True)
                payment = pay_serializer.save(
                    gym=request.gym,
                    received_by=request.user,
                )

        member.refresh_from_db(fields=["cp_balance"])

        return Response(
            {
                "subscription": SubscriptionSerializer(
                    subscription,
                    context=context,
                ).data,
                "payment": (
                    PaymentSerializer(payment, context=context).data
                    if payment else None
                ),
                "loyalty": {
                    "cp_balance": member.cp_balance,
                    "cp_spent": subscription.loyalty_cp_spent,
                    "discount": subscription.loyalty_discount,
                    "bonus_credited": plan_bonus_credited(subscription),
                },
            },
            status=status.HTTP_201_CREATED,
        )
