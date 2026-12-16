from decimal import Decimal

from django.db import IntegrityError, transaction
from rest_framework.exceptions import APIException

from gyms.timeutils import gym_today
from memberships.models import MemberSubscription

from .models import Attendance


class CheckInRefused(APIException):
    """A refusal the frontend can recognise by its 'code'."""

    def __init__(self, code, message, status_code=409):
        self.status_code = status_code
        super().__init__(detail={"code": code, "detail": message}, code=code)


def _member_pending_due(gym, member):
    total = Decimal("0.00")
    subs = MemberSubscription.objects.filter(
        gym=gym, member=member, is_cancelled=False
    ).prefetch_related("payments")
    for sub in subs:
        paid = sum((p.amount for p in sub.payments.all() if not p.is_void), Decimal("0.00"))
        if sub.price > paid:
            total += sub.price - paid
    return total


def check_in(*, gym, member, user, override=False, method=Attendance.Method.MANUAL):
    """Decide whether a member may enter, and record the visit if so.

    Expiry rule: a member whose plan ended up to gym.grace_days days ago is
    refused, but staff may override. Past that, or with no plan at all, the
    visit is refused and no override is possible: the plan must be renewed.
    """
    if not member.is_active:
        raise CheckInRefused(
            "member_inactive",
            "This member is deactivated. Reactivate them before checking in.",
            status_code=400,
        )

    today = gym_today(gym)
    if Attendance.objects.filter(gym=gym, member=member, date=today).exists():
        raise CheckInRefused("already_checked_in", "This member has already checked in today.")

    subscription = (
        MemberSubscription.objects.filter(
            gym=gym,
            member=member,
            is_cancelled=False,
            start_date__lte=today,
            end_date__gte=today,
        )
        .order_by("-end_date")
        .first()
    )

    if subscription is None:
        upcoming = (
            MemberSubscription.objects.filter(
                gym=gym, member=member, is_cancelled=False, start_date__gt=today
            )
            .order_by("start_date")
            .first()
        )
        if upcoming is not None:
            raise CheckInRefused(
                "plan_expired",
                f"Membership starts on {upcoming.start_date.strftime('%d-%m-%Y')} "
                f"({upcoming.plan_name}).",
            )

        last_ended = (
            MemberSubscription.objects.filter(
                gym=gym, member=member, is_cancelled=False, end_date__lt=today
            )
            .order_by("-end_date")
            .first()
        )
        days_over = (today - last_ended.end_date).days if last_ended else None

        if days_over is None:
            raise CheckInRefused(
                "plan_expired",
                "This member has no active membership. Please sell or renew a plan.",
            )
        if days_over > gym.grace_days:
            raise CheckInRefused(
                "plan_expired",
                f"Membership ended {days_over} days ago, past the {gym.grace_days}-day "
                "grace period. Renewal is required.",
            )
        if not override:
            raise CheckInRefused(
                "no_active_subscription",
                f"Membership ended {days_over} days ago. Staff can admit within the grace period.",
            )

    if gym.block_on_dues and not override:
        due = _member_pending_due(gym, member)
        if due > 0:
            raise CheckInRefused(
                "dues_blocked",
                f"Pending balance of \u20b9{due:,.2f} must be cleared before check-in.",
            )

    try:
        with transaction.atomic():
            attendance = Attendance.objects.create(
                gym=gym,
                member=member,
                date=today,
                was_override=(subscription is None) or (gym.block_on_dues and override),
                method=method,
                recorded_by=user,
            )
    except IntegrityError:
        raise CheckInRefused("already_checked_in", "This member has already checked in today.")

    return attendance, subscription, today