from datetime import timedelta
from itertools import groupby

from loyalty.models import LoyaltyConfig, PointTransaction, RewardTier

REWARD_ALERT_DAYS = 7  # how long a "member earned a reward" alert stays in the bell
MAX_REWARD_ALERTS = 10


def reward_alerts(gym, day_start):
    """Members who just earned enough CP for a renewal coupon (this gym only).

    An alert exists when one CP earning (a check-in or plan bonus) moved the member's
    balance across a coupon's CP line inside the last REWARD_ALERT_DAYS days, and the
    member still has enough CP for it today. The ledger is walked backwards from the
    member's current balance, so spending CP later removes the alert.
    """
    if LoyaltyConfig.objects.filter(gym=gym, is_enabled=False).exists():
        return []
    tiers = list(
        RewardTier.objects.filter(
            gym=gym,
            is_active=True,
            reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT,
        ).order_by("-cp_required")  # biggest first, so the best coupon reached wins
    )
    if not tiers:
        return []

    since = day_start - timedelta(days=REWARD_ALERT_DAYS - 1)
    rows = (
        PointTransaction.objects.filter(gym=gym, created_at__gte=since, member__is_active=True)
        .select_related("member")
        .order_by("member_id", "-id")
    )

    found = []
    for _member_id, group in groupby(rows, key=lambda r: r.member_id):
        entries = list(group)  # newest first
        member = entries[0].member
        after = member.cp_balance
        for tx in entries:
            before = after - tx.cp_amount
            if tx.cp_amount > 0:
                tier = next((t for t in tiers if before < t.cp_required <= after), None)
                if tier is not None and member.cp_balance >= tier.cp_required:
                    found.append(
                        (
                            tx.id,
                            {
                                "id": f"reward-{member.id}-{tier.id}-{tx.id}",
                                "kind": "reward",
                                "member": member.id,
                                "full_name": member.full_name,
                                "tier_name": tier.name,
                                "cp_required": tier.cp_required,
                                "discount_percent": tier.discount_percent,
                                "cp_balance": member.cp_balance,
                            },
                        )
                    )
                    break
            after = before

    found.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _tx_id, item in found[:MAX_REWARD_ALERTS]]