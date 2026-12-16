from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from attendance.models import Attendance
from loyalty.services import reverse_plan_bonus_if_unpaid
from members.models import Member
from memberships.models import MemberSubscription
from payments.models import Payment

from .models import MemberImport

UNDO_HOURS = 24


def undo_import(*, record_id, gym, user):
    """Reverse a completed import without deleting anything.

    Imported payments are voided, imported memberships cancelled (with any plan
    bonus CP reversed), and imported members deactivated, so the audit trail stays complete.
    """
    with transaction.atomic():
        record = MemberImport.objects.select_for_update().get(pk=record_id, gym=gym)
        now = timezone.now()

        if record.status != MemberImport.Status.COMPLETED:
            raise ValidationError("Only a completed import can be undone.")
        if record.undone_at:
            raise ValidationError("This import was already undone.")
        if now - record.confirmed_at > timedelta(hours=UNDO_HOURS):
            raise ValidationError(f"An import can only be undone within {UNDO_HOURS} hours.")

        imported_rows = [row for row in record.rows if row.get("status") == "imported"]
        stored_ids = [row["member_id"] for row in imported_rows if row.get("member_id")]

        if len(stored_ids) == record.imported_count:
            members = list(Member.objects.filter(gym=gym, pk__in=stored_ids))
        else:
            phones = [
                row["data"].get("phone")
                for row in imported_rows
                if row.get("data", {}).get("phone")
            ]
            window_end = record.confirmed_at + timedelta(minutes=5)
            members = list(
                Member.objects.filter(
                    gym=gym,
                    phone__in=phones,
                    created_at__gte=record.created_at,
                    created_at__lte=window_end,
                )
            )

        if len(members) != record.imported_count:
            raise ValidationError(
                "The imported members could not be matched safely, so nothing was changed."
            )

        ids = [m.id for m in members]
        if Attendance.objects.filter(gym=gym, member_id__in=ids).exists():
            raise ValidationError("Some of these members have already checked in, so the import cannot be undone.")

        cutoff = record.confirmed_at + timedelta(minutes=2)
        later_payment = Payment.objects.filter(
            gym=gym, member_id__in=ids, created_at__gt=cutoff
        ).exists()
        later_plan = MemberSubscription.objects.filter(
            gym=gym, member_id__in=ids, created_at__gt=cutoff
        ).exists()
        if later_payment or later_plan:
            raise ValidationError(
                "Some of these members have new payments or plans since the import, so it cannot be undone."
            )

        Payment.objects.filter(gym=gym, member_id__in=ids, is_void=False).update(
            is_void=True,
            void_reason="Import undone",
            voided_at=now,
            voided_by=user,
        )

        imported_subs = list(
            MemberSubscription.objects.filter(
                gym=gym, member_id__in=ids, is_cancelled=False
            ).select_related("gym", "member")
        )
        for sub in imported_subs:
            sub.is_cancelled = True
            sub.save(update_fields=["is_cancelled"])
            reverse_plan_bonus_if_unpaid(sub)

        Member.objects.filter(pk__in=ids).update(is_active=False)

        record.undone_at = now
        record.undone_by = user
        record.save(update_fields=["undone_at", "undone_by"])
        return record