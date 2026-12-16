from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from .wa_log import WhatsAppMessageLog

# Meta's published India rates, rupees per delivered message, before GST.
UTILITY_RATE = Decimal("0.115")
MARKETING_RATE = Decimal("0.8631")
GST_MULTIPLIER = Decimal("1.18")


def _cost(count, rate):
    amount = Decimal(count) * rate * GST_MULTIPLIER
    return str(amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def wa_log_payload(gym, limit=20):
    """What the Settings page shows: counts, estimated cost, and the newest messages."""
    month_start = timezone.localdate().replace(day=1)
    logs = WhatsAppMessageLog.objects.filter(gym=gym)
    month_count = logs.filter(created_at__date__gte=month_start).count()
    rows = [
        {
            "id": log.id,
            "member_name": log.member.full_name,
            "phone": log.phone,
            "kind": log.kind,
            "status": log.status,
            "text": log.text,
            "created_at": log.created_at.isoformat(),
        }
        for log in logs.select_related("member")[:limit]
    ]
    return {
        "month_count": month_count,
        "total_count": logs.count(),
        "month_cost_utility": _cost(month_count, UTILITY_RATE),
        "month_cost_marketing": _cost(month_count, MARKETING_RATE),
        "rows": rows,
    }