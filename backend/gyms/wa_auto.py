import re
from datetime import timedelta

from django.utils import timezone

from memberships.models import MemberSubscription

from .wa_log import WhatsAppMessageLog

KIND_EXPIRED = "expired"
RECENT_DAYS = 3  # only members whose plan ended in the last 3 days
DEFAULT_EXPIRED = (
    "Hi {member_name}, your {plan_name} membership at {gym_name} ended on {expiry_date}. "
    "Renew now and get back on track!"
)


def fill(text, values):
    """Replace {placeholders}; unknown ones are left as they are."""
    return re.sub(r"\{(\w+)\}", lambda m: values.get(m.group(1), m.group(0)), text)


def whatsapp_number(phone):
    """Digits only, +91 added for 10-digit Indian numbers. Empty string if it looks invalid."""
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10:
        digits = "91" + digits
    return digits if 11 <= len(digits) <= 15 else ""


def dry_run_expired(gym, today=None):
    """Log the 'plan expired' messages that WOULD be sent. Sends nothing."""
    result = {"new": [], "already": 0, "no_phone": 0}
    if not (gym.is_active and gym.auto_wa_enabled and gym.auto_wa_expired):
        return result

    today = today or timezone.localdate()
    template = (gym.wa_templates or {}).get("expired") or DEFAULT_EXPIRED

    # Each member's newest plan only (a member who renewed is not "expired").
    newest = {}
    subs = (
        MemberSubscription.objects.filter(gym=gym, is_cancelled=False, member__is_active=True)
        .select_related("member")
        .order_by("member_id", "-start_date", "-id")
    )
    for sub in subs:
        newest.setdefault(sub.member_id, sub)

    for sub in newest.values():
        if sub.status_on(today) != "expired":
            continue
        if (today - sub.end_date).days > RECENT_DAYS:
            continue
        number = whatsapp_number(sub.member.phone)
        if not number:
            result["no_phone"] += 1
            continue
        text = fill(
            template,
            {
                "member_name": sub.member.full_name,
                "gym_name": gym.name,
                "plan_name": sub.plan_name,
                "expiry_date": sub.end_date.strftime("%d-%m-%Y"),
            },
        )
        log, created = WhatsAppMessageLog.objects.get_or_create(
            subscription=sub,
            kind=KIND_EXPIRED,
            status=WhatsAppMessageLog.DRY_RUN,
            defaults={"gym": gym, "member": sub.member, "phone": number, "text": text},
        )
        if created:
            result["new"].append(log)
        else:
            result["already"] += 1
    return result