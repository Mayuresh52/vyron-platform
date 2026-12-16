from datetime import date, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .models import MemberImport
from .parsing import read_table
from .validation import validate_rows

PREVIEW_TTL = timedelta(hours=24)


class ImportRefused(APIException):
    """A refusal the frontend can recognise by its 'code'."""

    def __init__(self, code, message, status_code=409):
        self.status_code = status_code
        super().__init__(detail={"code": code, "detail": message}, code=code)


class _RowFailed(Exception):
    pass


def create_preview(*, gym, user, uploaded):
    """Read and validate the file. Saves only the preview, never any members."""
    rows, ignored = read_table(uploaded)
    results = validate_rows(gym, rows, gym_today(gym))

    def count(status):
        return sum(1 for row in results if row["status"] == status)

    record = MemberImport.objects.create(
        gym=gym,
        filename=(uploaded.name or "upload")[:255],
        total_rows=len(results),
        valid_count=count("valid"),
        invalid_count=count("invalid"),
        duplicate_count=count("duplicate"),
        rows=results,
        created_by=user,
    )
    return record, ignored


def _import_row(*, gym, user, record, data, plans):
    member = Member.objects.create(
        gym=gym,
        created_by=user,
        full_name=data["full_name"],
        phone=data["phone"],
        email=data["email"],
        gender=data["gender"],
        date_of_birth=date.fromisoformat(data["date_of_birth"]) if data["date_of_birth"] else None,
        address=data["address"],
        emergency_contact=data["emergency_contact"],
    )
    subscription = None
    if data["plan_id"]:
        plan = plans.get(data["plan_id"])
        if plan is None or not plan.is_active:
            raise _RowFailed("The plan no longer exists or is inactive.")
        subscription = MemberSubscription.objects.create(
            gym=gym,
            member=member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            bonus_cp=plan.bonus_cp,
            start_date=date.fromisoformat(data["start_date"]),
            end_date=date.fromisoformat(data["end_date"]),
            created_by=user,
        )
    if data["amount"]:
        Payment.objects.create(
            gym=gym,
            member=member,
            subscription=subscription,
            amount=Decimal(data["amount"]),
            method=data["method"],
            paid_on=date.fromisoformat(data["paid_on"]),
            notes=f"Imported (batch {record.id})",
            received_by=user,
        )
    return member


def confirm_import(*, record_id, gym, user):
    with transaction.atomic():
        record = MemberImport.objects.select_for_update().get(pk=record_id, gym=gym)
        if record.status != MemberImport.Status.PREVIEWED:
            raise ImportRefused("already_confirmed", "This import has already been completed.")
        if record.created_at < timezone.now() - PREVIEW_TTL:
            raise ImportRefused(
                "preview_expired", "This preview is more than 24 hours old. Upload the file again."
            )

        plans = {p.id: p for p in MembershipPlan.objects.filter(gym=gym)}
        known_phones = set(Member.objects.filter(gym=gym).values_list("phone", flat=True))
        imported = skipped = 0

        for row in record.rows:
            if row["status"] != "valid":
                continue
            data = row["data"]
            if data["phone"] in known_phones:
                row["status"] = "skipped"
                row["errors"] = ["A member with this phone was added after the preview."]
                skipped += 1
                continue
            try:
                with transaction.atomic():
                    member = _import_row(
                        gym=gym, user=user, record=record, data=data, plans=plans
                    )
            except _RowFailed as exc:
                row["status"], row["errors"] = "skipped", [str(exc)]
                skipped += 1
            except IntegrityError:
                row["status"] = "skipped"
                row["errors"] = ["Could not be saved (it may have been added at the same time)."]
                skipped += 1
            else:
                row["status"], row["member_id"] = "imported", member.id
                known_phones.add(data["phone"])
                imported += 1

        record.status = MemberImport.Status.COMPLETED
        record.imported_count = imported
        record.skipped_count = skipped
        record.confirmed_by = user
        record.confirmed_at = timezone.now()
        record.save()
    return record