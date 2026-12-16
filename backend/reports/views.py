from collections import defaultdict
import csv
from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Count, DecimalField, Exists, Max, OuterRef, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from attendance.models import Attendance
from gyms.models import GymMembership
from gyms.params import date_param
from gyms.tenancy import HasGymAccess
from gyms.timeutils import gym_today
from loyalty.models import PointTransaction
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .reward_alerts import reward_alerts

Role = GymMembership.Role

TRUNC = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth}
MAX_DAYS = 3660  # about 10 years


class RevenueReportView(APIView):
    """Money received, excluding voided payments. Owner only."""

    permission_classes = [HasGymAccess]
    read_perm = "view_revenue"

    def get(self, request):
        today = gym_today(request.gym)
        date_from = date_param(request, "date_from") or today.replace(day=1)
        date_to = date_param(request, "date_to") or today
        if date_from > date_to:
            raise ValidationError({"date_from": "Must not be after date_to."})
        if (date_to - date_from).days > MAX_DAYS:
            raise ValidationError("Choose a range of 10 years or less.")

        group = request.query_params.get("group", "day")
        if group not in TRUNC:
            raise ValidationError({"group": "Use day, week or month."})

        # Void payments are never revenue.
        payments = Payment.objects.filter(
            gym=request.gym,
            is_void=False,
            paid_on__gte=date_from,
            paid_on__lte=date_to,
        )

        totals = payments.aggregate(total=Sum("amount"), count=Count("id"))

        by_period = (
            payments.annotate(period=TRUNC[group]("paid_on"))
            .values("period")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("period")
        )
        by_method = (
            payments.values("method")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("method")
        )

        return Response(
            {
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "group": group,
                "total": totals["total"] or Decimal("0.00"),
                "count": totals["count"],
                "by_period": [
                    {"period": str(r["period"])[:10], "total": r["total"], "count": r["count"]}
                    for r in by_period
                ],
                "by_method": [
                    {"method": r["method"], "total": r["total"], "count": r["count"]}
                    for r in by_method
                ],
            }
        )


def int_param(request, name, default, low, high):
    raw = request.query_params.get(name)
    if raw is None:
        return default
    if not raw.isdigit() or not (low <= int(raw) <= high):
        raise ValidationError({name: f"Use a whole number from {low} to {high}."})
    return int(raw)


class AttendanceReportView(APIView):
    """Check-ins per day, today's count, busiest weekdays, absent members."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        today = gym_today(request.gym)
        date_from = date_param(request, "date_from") or today - timedelta(days=29)
        date_to = date_param(request, "date_to") or today
        if date_from > date_to:
            raise ValidationError({"date_from": "Must not be after date_to."})
        if (date_to - date_from).days > MAX_DAYS:
            raise ValidationError("Choose a range of 10 years or less.")
        absent_days = int_param(request, "absent_days", 14, 1, 365)

        checkins = Attendance.objects.filter(
            gym=request.gym, date__gte=date_from, date__lte=date_to
        )
        per_day = list(
            checkins.values("date").annotate(count=Count("id")).order_by("date")
        )
        weekdays = defaultdict(int)
        for row in per_day:
            weekdays[row["date"].strftime("%A")] += row["count"]
        busiest = sorted(weekdays.items(), key=lambda kv: -kv[1])

        # Active members with no visit in the last `absent_days` days.
        cutoff = today - timedelta(days=absent_days)
        last_visit = dict(
            Attendance.objects.filter(gym=request.gym)
            .values_list("member_id")
            .annotate(last=Max("date"))
        )
        absent = []
        # Same meaning of "active" as the Active plans card: a plan is running today.
        running = MemberSubscription.objects.filter(
            gym=request.gym,
            member=OuterRef("pk"),
            is_cancelled=False,
            start_date__lte=today,
            end_date__gte=today,
        )
        members_with_plan = Member.objects.filter(
            gym=request.gym, is_active=True
        ).filter(Exists(running))
        for member in members_with_plan:
            last = last_visit.get(member.id)
            if last is None or last < cutoff:
                absent.append(
                    {
                        "member": member.id,
                        "full_name": member.full_name,
                        "phone": member.phone,
                        "last_visit": last.isoformat() if last else None,
                    }
                )
        absent.sort(key=lambda r: (r["last_visit"] or ""))

        return Response(
            {
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "today_count": Attendance.objects.filter(
                    gym=request.gym, date=today
                ).count(),
                "total": sum(r["count"] for r in per_day),
                "per_day": [
                    {"date": r["date"].isoformat(), "count": r["count"]} for r in per_day
                ],
                "busiest_weekdays": [{"weekday": d, "count": c} for d, c in busiest],
                "absent_days": absent_days,
                "absent_count": len(absent),
                "absent_members": absent[:50],
            }
        )


class RenewalReportView(APIView):
    """Members whose latest subscription ends soon or ended recently."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        today = gym_today(request.gym)
        within = int_param(request, "within_days", 7, 1, 90)
        recent = int_param(request, "recent_days", 30, 1, 365)

        subs = MemberSubscription.objects.filter(
            gym=request.gym,
            is_cancelled=False,
            end_date__gte=today - timedelta(days=recent),
            member__is_active=True,
        ).select_related("member")

        latest = {}
        for sub in subs:
            if sub.member_id not in latest or sub.end_date > latest[sub.member_id].end_date:
                latest[sub.member_id] = sub

        def row(sub):
            return {
                "member": sub.member_id,
                "full_name": sub.member.full_name,
                "phone": sub.member.phone,
                "plan_name": sub.plan_name,
                "end_date": sub.end_date.isoformat(),
                "days_left": (sub.end_date - today).days,
            }

        ending = [s for s in latest.values() if today <= s.end_date <= today + timedelta(days=within)]
        expired = [s for s in latest.values() if s.end_date < today]
        ending.sort(key=lambda s: s.end_date)
        expired.sort(key=lambda s: s.end_date, reverse=True)

        return Response(
            {
                "within_days": within,
                "recent_days": recent,
                "ending_soon": [row(s) for s in ending],
                "recently_expired": [row(s) for s in expired],
            }
        )


class MemberStatsView(APIView):
    """Headcounts by membership state. Uses the same date rules as status_on()."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        gym = request.gym
        today = gym_today(gym)

        # "New this month" means the gym's own calendar month.
        try:
            tz = ZoneInfo(gym.settings.timezone)
        except (ObjectDoesNotExist, ZoneInfoNotFoundError):
            tz = ZoneInfo("UTC")
        month_start = datetime.combine(today.replace(day=1), time.min, tzinfo=tz)

        subs = MemberSubscription.objects.filter(
            gym=gym, member=OuterRef("pk"), is_cancelled=False
        )
        members = Member.objects.filter(gym=gym)
        live = members.filter(is_active=True).annotate(
            running=Exists(subs.filter(start_date__lte=today, end_date__gte=today)),
            current_or_future=Exists(subs.filter(end_date__gte=today)),
            ever=Exists(
                MemberSubscription.objects.filter(gym=gym, member=OuterRef("pk"))
            ),
        )
        return Response(
            {
                "as_of": today.isoformat(),
                "total": members.count(),
                "deactivated": members.filter(is_active=False).count(),
                "active_members": live.count(),
                "with_active_subscription": live.filter(running=True).count(),
                "upcoming_only": live.filter(running=False, current_or_future=True).count(),
                "expired": live.filter(current_or_future=False, ever=True).count(),
                "never_subscribed": live.filter(ever=False).count(),
                "new_this_month": members.filter(created_at__gte=month_start).count(),
            }
        )


LIST_GROUPS = ("active", "expired", "new", "expiring", "inactive", "checkins")


class MemberListView(APIView):
    """The members behind each dashboard card, with phone and plan details."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        gym = request.gym
        today = gym_today(gym)
        group = request.query_params.get("group")
        if group not in LIST_GROUPS:
            raise ValidationError({"group": f"Use one of: {', '.join(LIST_GROUPS)}."})

        subs = MemberSubscription.objects.filter(
            gym=gym, member=OuterRef("pk"), is_cancelled=False
        )
        members = Member.objects.filter(gym=gym).annotate(
            latest_end=Max(
                "subscriptions__end_date", filter=Q(subscriptions__is_cancelled=False)
            )
        )

        if group == "active":
            members = members.filter(is_active=True).filter(
                Exists(subs.filter(start_date__lte=today, end_date__gte=today))
            )
        elif group == "expired":
            ever = MemberSubscription.objects.filter(gym=gym, member=OuterRef("pk"))
            members = members.filter(is_active=True).filter(
                ~Exists(subs.filter(end_date__gte=today)), Exists(ever)
            )
        elif group == "new":
            try:
                tz = ZoneInfo(gym.settings.timezone)
            except (ObjectDoesNotExist, ZoneInfoNotFoundError):
                tz = ZoneInfo("UTC")
            month_start = datetime.combine(today.replace(day=1), time.min, tzinfo=tz)
            members = members.filter(created_at__gte=month_start)
        elif group == "expiring":
            low = int_param(request, "min_days", 3, 0, 90)
            high = int_param(request, "max_days", 5, 0, 90)
            if low > high:
                raise ValidationError({"min_days": "Must not be above max_days."})
            members = members.filter(
                is_active=True,
                latest_end__gte=today + timedelta(days=low),
                latest_end__lte=today + timedelta(days=high),
            )
        elif group == "inactive":
            # Same rule as the dashboard card: a plan is running and no recent visit.
            days = int_param(request, "absent_days", 14, 1, 365)
            cutoff = today - timedelta(days=days)
            recent = Attendance.objects.filter(
                gym=gym, member=OuterRef("pk"), date__gte=cutoff
            )
            members = members.filter(is_active=True).filter(
                Exists(subs.filter(start_date__lte=today, end_date__gte=today)),
                ~Exists(recent),
            )
        else:  # checkins today
            visited = Attendance.objects.filter(gym=gym, date=today).values("member_id")
            members = members.filter(id__in=visited)

        if group == "expired" and "ended_days_ago" in request.query_params:
            ago = int_param(request, "ended_days_ago", 1, 1, 365)
            members = members.filter(latest_end=today - timedelta(days=ago))
        members = list(members.order_by("full_name")[:200])
        ids = [m.id for m in members]

        latest_sub = {}
        for sub in MemberSubscription.objects.filter(
            gym=gym, member_id__in=ids, is_cancelled=False
        ).order_by("member_id", "-end_date"):
            latest_sub.setdefault(sub.member_id, sub)
        last_visit = dict(
            Attendance.objects.filter(gym=gym, member_id__in=ids)
            .values_list("member_id")
            .annotate(last=Max("date"))
        )

        rows = []
        for m in members:
            sub = latest_sub.get(m.id)
            last = last_visit.get(m.id)
            rows.append(
                {
                    "member": m.id,
                    "full_name": m.full_name,
                    "phone": m.phone,
                    "is_active": m.is_active,
                    "plan_name": sub.plan_name if sub else None,
                    "end_date": sub.end_date.isoformat() if sub else None,
                    "days_left": (sub.end_date - today).days if sub else None,
                    "last_visit": last.isoformat() if last else None,
                }
            )
        if group == "expiring":
            rows.sort(key=lambda r: r["end_date"])
        if group == "inactive":
            rows.sort(key=lambda r: r["last_visit"] or "")
        return Response({"group": group, "count": len(rows), "results": rows})


class PlanDetailReportView(APIView):
    """One plan's details and everyone who bought it: current and previous."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request, plan_id):
        # Another gym's plan is simply "not found".
        plan = get_object_or_404(MembershipPlan, id=plan_id, gym=request.gym)
        today = gym_today(request.gym)

        subs = (
            MemberSubscription.objects.filter(gym=request.gym, plan=plan)
            .select_related("member")
            .order_by("-start_date", "-id")
        )
        by_member = {}
        for sub in subs:
            by_member.setdefault(sub.member_id, []).append(sub)

        current, previous = [], []
        for member_subs in by_member.values():
            states = [(s, s.status_on(today)) for s in member_subs]
            # Prefer a running purchase, then an upcoming one, else the latest.
            chosen = (
                next((p for p in states if p[1] == "active"), None)
                or next((p for p in states if p[1] == "upcoming"), None)
                or states[0]
            )
            sub, state = chosen
            row = {
                "member": sub.member_id,
                "full_name": sub.member.full_name,
                "phone": sub.member.phone,
                "member_is_active": sub.member.is_active,
                "status": state,
                "start_date": sub.start_date.isoformat(),
                "end_date": sub.end_date.isoformat(),
                "days_left": (sub.end_date - today).days,
                "price_paid": sub.price,
                "purchases": len(member_subs),
            }
            (current if state in ("active", "upcoming") else previous).append(row)

        current.sort(key=lambda r: r["end_date"])
        previous.sort(key=lambda r: r["end_date"], reverse=True)

        return Response(
            {
                "plan": {
                    "id": plan.id,
                    "name": plan.name,
                    "duration_days": plan.duration_days,
                    "price": plan.price,
                    "is_active": plan.is_active,
                    "created_at": plan.created_at,
                },
                "counts": {
                    "current": len(current),
                    "previous": len(previous),
                    "total_purchases": sum(len(v) for v in by_member.values()),
                },
                "current": current[:300],
                "previous": previous[:300],
            }
        )


class DuesReportView(APIView):
    """Pending dues: plan price minus payments linked to that plan (void excluded).

    Optional: ?search= (name or phone), ?limit= (1-200, default 200), ?page=.
    `count` and `total_due` always cover every member with dues.
    """

    permission_classes = [HasGymAccess]
    read_perm = "view_payments"

    def get(self, request):
        gym = request.gym
        today = gym_today(gym)
        search = request.query_params.get("search", "").strip()[:50].lower()
        limit = int_param(request, "limit", 200, 1, 200)
        page = int_param(request, "page", 1, 1, 100000)

        paid = Coalesce(
            Sum("payments__amount", filter=Q(payments__is_void=False)),
            Value(Decimal("0.00")),
            output_field=DecimalField(max_digits=12, decimal_places=2),
        )
        subs = (
            MemberSubscription.objects.filter(gym=gym, is_cancelled=False)
            .select_related("member")
            .annotate(paid_amount=paid)
            .order_by("member_id", "-start_date", "-id")
        )

        by_member = {}
        for sub in subs:
            due = sub.price - sub.paid_amount
            if due <= 0:
                continue
            row = by_member.get(sub.member_id)
            if row is None:
                # Newest unpaid plan comes first, so it names the row.
                row = by_member[sub.member_id] = {
                    "member": sub.member_id,
                    "full_name": sub.member.full_name,
                    "phone": sub.member.phone,
                    "subscription": sub.id,
                    "subscription_due": due,
                    "plan_name": sub.plan_name,
                    "end_date": sub.end_date.isoformat(),
                    "price": Decimal("0.00"),
                    "paid": Decimal("0.00"),
                    "due": Decimal("0.00"),
                    "plans": 0,
                }
            row["price"] += sub.price
            row["paid"] += sub.paid_amount
            row["due"] += due
            row["plans"] += 1

        rows = sorted(by_member.values(), key=lambda r: r["due"], reverse=True)
        matched = rows
        if search:
            matched = [
                r for r in rows
                if search in r["full_name"].lower() or search in r["phone"]
            ]
        start = (page - 1) * limit

        collected = Payment.objects.filter(
            gym=gym, is_void=False, paid_on=today
        ).aggregate(total=Sum("amount"))["total"]

        month = {
            r["method"]: r["total"]
            for r in Payment.objects.filter(
                gym=gym,
                is_void=False,
                paid_on__gte=today.replace(day=1),
                paid_on__lte=today,
            )
            .values("method")
            .annotate(total=Sum("amount"))
        }
        by_method = {
            m: month.get(m, Decimal("0.00")) for m in ("upi", "cash", "bank_transfer")
        }

        return Response(
            {
                "as_of": today.isoformat(),
                "total_due": sum((r["due"] for r in rows), Decimal("0.00")),
                "count": len(rows),
                "matched": len(matched),
                "collected_today": collected or Decimal("0.00"),
                "collected_month": sum(month.values(), Decimal("0.00")),
                "month_by_method": by_method,
                "results": matched[start : start + limit],
            }
        )


def _csv_safe(value):
    """Stop Excel from running text that starts like a formula."""
    text = str(value or "")
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


class RecentPaymentsView(APIView):
    """Payments with member names. Filters: search, method, date_from, date_to,
    voided=true|false, limit (default 30), page. ?export=csv is owner only."""

    permission_classes = [HasGymAccess]
    read_perm = "view_payments"

    def get(self, request):
        qp = request.query_params
        payments = Payment.objects.filter(gym=request.gym).select_related(
            "member", "subscription", "receipt"
        )
        date_from = date_param(request, "date_from")
        date_to = date_param(request, "date_to")
        if date_from and date_to and date_from > date_to:
            raise ValidationError({"date_from": "Must not be after date_to."})
        if date_from:
            payments = payments.filter(paid_on__gte=date_from)
        if date_to:
            payments = payments.filter(paid_on__lte=date_to)
        if qp.get("voided") == "true":
            payments = payments.filter(is_void=True)
        elif qp.get("voided") == "false":
            payments = payments.filter(is_void=False)
        method = qp.get("method")
        if method in Payment.Method.values:
            payments = payments.filter(method=method)
        search = qp.get("search", "").strip()[:50]
        if search:
            payments = payments.filter(
                Q(member__full_name__icontains=search)
                | Q(member__phone__icontains=search)
                | Q(reference__icontains=search)
            )
        payments = payments.order_by("-paid_on", "-id")

        if qp.get("export") == "csv":
            if request.membership.role != Role.OWNER:
                raise PermissionDenied("Only the gym owner can export payments.")
            response = HttpResponse(content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = 'attachment; filename="payments.csv"'
            response.write("\ufeff")  # lets Excel read the rupee sign and names
            writer = csv.writer(response)
            writer.writerow(
                ["Date", "Receipt", "Member", "Phone", "Amount", "Method",
                 "Reference", "Plan", "Status"]
            )
            for p in payments.iterator():
                writer.writerow(
                    [
                        p.paid_on.strftime("%d-%m-%Y"),
                        p.receipt.code if hasattr(p, "receipt") else "",
                        _csv_safe(p.member.full_name),
                        _csv_safe(p.member.phone),
                        p.amount,
                        p.get_method_display(),
                        _csv_safe(p.reference),
                        _csv_safe(p.subscription.plan_name if p.subscription else ""),
                        "Void" if p.is_void else "Paid",
                    ]
                )
            return response

        limit = int_param(request, "limit", 30, 1, 100)
        page = int_param(request, "page", 1, 1, 100000)
        start = (page - 1) * limit
        return Response(
            {
                "count": payments.count(),
                "results": [
                    {
                        "id": p.id,
                        "member": p.member_id,
                        "full_name": p.member.full_name,
                        "phone": p.member.phone,
                        "amount": p.amount,
                        "method": p.method,
                        "paid_on": p.paid_on.isoformat(),
                        "reference": p.reference,
                        "plan_name": p.subscription.plan_name if p.subscription else None,
                        "is_void": p.is_void,
                        "void_reason": p.void_reason,
                        "receipt_number": p.receipt.code if hasattr(p, "receipt") else None,
                        "receipt_token": p.receipt.token if hasattr(p, "receipt") else None,
                    }
                    for p in payments[start : start + limit]
                ],
            }
        )


class AlertsView(APIView):
    """What needs attention today. Worked out live; nothing is stored.

    expired    = plan ended yesterday (so it is expired as of today)
    expiring   = plan ends in 3 to 5 days
    checkin    = member checked in today (with any CP earned)
    payment    = money received today (void excluded)
    new_member = joined today
    """

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        gym = request.gym
        today = gym_today(gym)
        try:
            tz = ZoneInfo(gym.settings.timezone)
        except (ObjectDoesNotExist, ZoneInfoNotFoundError):
            tz = ZoneInfo("UTC")
        day_start = datetime.combine(today, time.min, tzinfo=tz)

        # Only the member's newest plan counts, like the dashboard cards.
        latest = {}
        subs = MemberSubscription.objects.filter(
            gym=gym,
            is_cancelled=False,
            member__is_active=True,
            end_date__gte=today - timedelta(days=1),
        ).select_related("member")
        for sub in subs:
            if sub.member_id not in latest or sub.end_date > latest[sub.member_id].end_date:
                latest[sub.member_id] = sub

        results = []
        for sub in sorted(latest.values(), key=lambda s: s.end_date):
            days_left = (sub.end_date - today).days
            if days_left == -1:
                kind = "expired"
            elif 3 <= days_left <= 5:
                kind = "expiring"
            else:
                continue
            results.append(
                {
                    "id": f"{kind}-{sub.member_id}-{sub.end_date.isoformat()}",
                    "kind": kind,
                    "member": sub.member_id,
                    "full_name": sub.member.full_name,
                    "plan_name": sub.plan_name,
                    "end_date": sub.end_date.isoformat(),
                    "days_left": days_left,
                }
            )

        checkins = list(
            Attendance.objects.filter(gym=gym, date=today)
            .select_related("member")
            .order_by("-checked_in_at", "-id")[:10]
        )
        cp_by_ref = dict(
            PointTransaction.objects.filter(
                gym=gym,
                source_type=PointTransaction.SourceType.CHECKIN,
                reference_id__in=[f"att-{c.id}" for c in checkins],
            ).values_list("reference_id", "cp_amount")
        )
        for c in checkins:
            results.append(
                {
                    "id": f"checkin-{c.id}",
                    "kind": "checkin",
                    "member": c.member_id,
                    "full_name": c.member.full_name,
                    "method": c.method,
                    "cp_earned": cp_by_ref.get(f"att-{c.id}", 0),
                }
            )

        payments = (
            Payment.objects.filter(gym=gym, is_void=False, paid_on=today)
            .select_related("member")
            .order_by("-id")[:10]
        )
        for p in payments:
            results.append(
                {
                    "id": f"payment-{p.id}",
                    "kind": "payment",
                    "member": p.member_id,
                    "full_name": p.member.full_name,
                    "amount": p.amount,
                    "method": p.method,
                }
            )

        newcomers = Member.objects.filter(
            gym=gym,
            created_at__gte=day_start,
            created_at__lt=day_start + timedelta(days=1),
        ).order_by("-id")[:10]
        for m in newcomers:
            results.append(
                {
                    "id": f"new-{m.id}",
                    "kind": "new_member",
                    "member": m.id,
                    "full_name": m.full_name,
                }
            )

        results = reward_alerts(gym, day_start) + results
        return Response({"as_of": today.isoformat(), "count": len(results), "results": results})


class SearchView(APIView):
    """Quick search for the top bar: members by name or phone, plans by name."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request):
        q = request.query_params.get("q", "").strip()[:50]
        if len(q) < 2:
            return Response({"q": q, "members": [], "plans": []})

        members = (
            Member.objects.filter(gym=request.gym)
            .filter(Q(full_name__icontains=q) | Q(phone__icontains=q))
            .order_by("-is_active", "full_name")[:6]
        )
        plans = MembershipPlan.objects.filter(
            gym=request.gym, name__icontains=q
        ).order_by("name")[:5]

        return Response(
            {
                "q": q,
                "members": [
                    {
                        "id": m.id,
                        "full_name": m.full_name,
                        "phone": m.phone,
                        "is_active": m.is_active,
                    }
                    for m in members
                ],
                "plans": [
                    {
                        "id": p.id,
                        "name": p.name,
                        "duration_days": p.duration_days,
                        "price": p.price,
                    }
                    for p in plans
                ],
            }
        )