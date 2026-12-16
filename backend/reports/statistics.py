from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce, ExtractHour
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from attendance.models import Attendance
from gyms.models import GymMembership
from gyms.params import date_param
from gyms.tenancy import HasGymAccess
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription
from payments.models import Payment

Role = GymMembership.Role

GROUPS = ("day", "week", "month")
MAX_DAYS = 3660  # about 10 years


def _period_key(day, group):
    """The first day of the week or month that `day` falls in (Monday weeks)."""
    if group == "week":
        return day - timedelta(days=day.weekday())
    if group == "month":
        return day.replace(day=1)
    return day


class StatisticsView(APIView):
    """History and growth numbers for the Statistics page. Owner only.

    Query: date_from, date_to (default: last 30 days), group = day | week | month.

    renewal.ended    = plans whose last day fell in the range and is already over
    renewal.renewed  = of those, plans after which the member bought another plan
                       (at any time, up to today). Churned = ended - renewed.
    plans.renewals   = plans that started in the range and are not the member's first
    Cancelled plans and voided payments never count.
    """

    permission_classes = [HasGymAccess]
    read_perm = "view_revenue"

    def get(self, request):
        gym = request.gym
        today = gym_today(gym)
        date_from = date_param(request, "date_from") or today - timedelta(days=29)
        date_to = date_param(request, "date_to") or today
        if date_from > date_to:
            raise ValidationError({"date_from": "Must not be after date_to."})
        if (date_to - date_from).days > MAX_DAYS:
            raise ValidationError("Choose a range of 10 years or less.")
        group = request.query_params.get("group", "day")
        if group not in GROUPS:
            raise ValidationError({"group": "Use day, week or month."})

        try:
            tz = ZoneInfo(gym.settings.timezone)
        except (ObjectDoesNotExist, ZoneInfoNotFoundError):
            tz = ZoneInfo("UTC")
        start = datetime.combine(date_from, time.min, tzinfo=tz)
        end = datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=tz)

        series = defaultdict(
            lambda: {"new_members": 0, "first_purchases": 0, "renewals": 0}
        )

        # New members, counted on the gym's own calendar days.
        new_members = 0
        joined = Member.objects.filter(
            gym=gym, created_at__gte=start, created_at__lt=end
        ).values_list("created_at", flat=True)
        for created in joined:
            day = created.astimezone(tz).date()
            series[_period_key(day, group)]["new_members"] += 1
            new_members += 1
        members_at_start = Member.objects.filter(gym=gym, created_at__lt=start).count()

        # Plans sold (first purchase or renewal) and how many ended plans were renewed.
        plans_by_member = defaultdict(list)
        for member_id, plan_start, plan_end in (
            MemberSubscription.objects.filter(gym=gym, is_cancelled=False)
            .order_by("member_id", "start_date", "id")
            .values_list("member_id", "start_date", "end_date")
        ):
            plans_by_member[member_id].append((plan_start, plan_end))

        first_purchases = renewals = ended = renewed = 0
        for plans in plans_by_member.values():
            for i, (plan_start, plan_end) in enumerate(plans):
                if date_from <= plan_start <= date_to:
                    key = _period_key(plan_start, group)
                    if i == 0:
                        first_purchases += 1
                        series[key]["first_purchases"] += 1
                    else:
                        renewals += 1
                        series[key]["renewals"] += 1
                if date_from <= plan_end <= date_to and plan_end < today:
                    ended += 1
                    if i < len(plans) - 1:  # a later plan exists
                        renewed += 1
        rate = round(renewed * 100 / ended, 1) if ended else None

        # Check-ins by hour of the gym's day.
        hours = {
            r["hour"]: r["count"]
            for r in Attendance.objects.filter(
                gym=gym, date__gte=date_from, date__lte=date_to
            )
            .annotate(hour=ExtractHour("checked_in_at", tzinfo=tz))
            .values("hour")
            .annotate(count=Count("id"))
            .order_by()
        }
        peak_hours = [{"hour": h, "count": hours.get(h, 0)} for h in range(24)]

        # Money per paying member.
        paid = Payment.objects.filter(
            gym=gym, is_void=False, paid_on__gte=date_from, paid_on__lte=date_to
        ).aggregate(total=Sum("amount"), members=Count("member", distinct=True))
        revenue_total = paid["total"] or Decimal("0.00")
        paying = paid["members"] or 0
        average = (
            (revenue_total / paying).quantize(Decimal("0.01")) if paying else Decimal("0.00")
        )

        # ---- Extra statistics (8 Dec 2026): retention, collection, growth ----
        def running(plans, day):
            return any(s <= day <= e for s, e in plans)

        as_of_end = min(date_to, today)
        start_count = retained = 0
        if date_from <= today:
            for plans in plans_by_member.values():
                if running(plans, date_from):
                    start_count += 1
                    if running(plans, as_of_end):
                        retained += 1
        retention_rate = round(retained * 100 / start_count, 1) if start_count else None

        lost_members = 0
        for plans in plans_by_member.values():
            last_end = max(e for _, e in plans)
            if date_from <= last_end <= date_to and last_end < today:
                lost_members += 1

        billed = collected = Decimal("0.00")
        started = MemberSubscription.objects.filter(
            gym=gym, is_cancelled=False, start_date__gte=date_from, start_date__lte=date_to
        ).annotate(
            paid_amount=Coalesce(
                Sum("payments__amount", filter=Q(payments__is_void=False)),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            )
        )
        for sub in started:
            billed += sub.price
            collected += min(sub.paid_amount, sub.price)
        collection_rate = round(float(collected * 100 / billed), 1) if billed else None

        length = (date_to - date_from).days + 1
        prev_to = date_from - timedelta(days=1)
        prev_from = prev_to - timedelta(days=length - 1)
        prev_total = Payment.objects.filter(
            gym=gym, is_void=False, paid_on__gte=prev_from, paid_on__lte=prev_to
        ).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        growth_pct = (
            round(float((revenue_total - prev_total) * 100 / prev_total), 1) if prev_total else None
        )
# Revenue & subscriptions sold by plan (void payments & cancelled plans excluded).
        plan_sales = {}
        for sub in started.select_related("plan"):
            pid = sub.plan_id
            entry = plan_sales.setdefault(
                pid,
                {
                    "plan_id": pid,
                    "plan_name": sub.plan_name,
                    "subscriptions": 0,
                    "billed": Decimal("0.00"),
                    "collected": Decimal("0.00"),
                },
            )
            entry["subscriptions"] += 1
            entry["billed"] += sub.price
            entry["collected"] += min(sub.paid_amount, sub.price)

        plan_breakdown = sorted(
            plan_sales.values(),
            key=lambda r: (r["collected"], r["billed"], r["subscriptions"]),
            reverse=True,
        )

        # 7x24 attendance matrix (Monday=0 .. Sunday=6) in the gym's local timezone.
        matrix = [[0] * 24 for _ in range(7)]
        for ts in Attendance.objects.filter(
            gym=gym, date__gte=date_from, date__lte=date_to
        ).values_list("checked_in_at", flat=True):
            local_dt = ts.astimezone(tz)
            matrix[local_dt.weekday()][local_dt.hour] += 1
        return Response(
            {
                "plan_breakdown": plan_breakdown,
                "weekday_hours": matrix,                
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "group": group,
                "new_members": {"total": new_members, "members_at_start": members_at_start},
                "plans": {"first_purchases": first_purchases, "renewals": renewals},
                "renewal": {
                    "ended": ended,
                    "renewed": renewed,
                    "churned": ended - renewed,
                    "rate": rate,
                },
                "peak_hours": peak_hours,
                "retention": {
                    "members_at_start": start_count,
                    "retained": retained,
                    "lost": start_count - retained,
                    "rate": retention_rate,
                },
                "collection": {
                    "billed": billed,
                    "collected": collected,
                    "outstanding": billed - collected,
                    "rate": collection_rate,
                },
                "membership_growth": {
                    "new_members": new_members,
                    "lost_members": lost_members,
                    "net": new_members - lost_members,
                },
                "revenue_growth": {
                    "previous_from": prev_from.isoformat(),
                    "previous_to": prev_to.isoformat(),
                    "previous_total": prev_total,
                    "change": revenue_total - prev_total,
                    "percent": growth_pct,
                },
                "revenue": {
                    "total": revenue_total,
                    "paying_members": paying,
                    "avg_per_paying_member": average,
                },
                "by_period": [
                    {"period": k.isoformat(), **v} for k, v in sorted(series.items())
                ],
            }
        )
