"""All CP logic lives here. Every function is safe to call twice."""

import math
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from rest_framework.exceptions import ValidationError

from members.models import Member

from .models import LoyaltyConfig, PointTransaction, RewardTier

Source = PointTransaction.SourceType


def get_config(gym):
    config, _ = LoyaltyConfig.objects.get_or_create(gym=gym)
    return config


def add_points(*, gym, member, cp_amount, source_type, reference_id, note=""):
    """Write one ledger row and update the cached balance, together.

    Returns the new row, or None if this reference was already used (so a
    repeat call never pays out twice).
    """
    if cp_amount == 0:
        return None
    with transaction.atomic():
        # Locking the member row makes two simultaneous changes take turns.
        locked = Member.objects.select_for_update().get(pk=member.pk, gym=gym)
        if PointTransaction.objects.filter(
            gym=gym, source_type=source_type, reference_id=reference_id
        ).exists():
            return None
        row = PointTransaction.objects.create(
            gym=gym,
            member=locked,
            cp_amount=cp_amount,
            source_type=source_type,
            reference_id=reference_id,
            note=note[:255],
        )
        locked.cp_balance += cp_amount
        locked.save(update_fields=["cp_balance"])
    member.cp_balance = locked.cp_balance  # keep the caller's copy up to date
    return row


def _brief(tier):
    return {
        "id": tier.id,
        "name": tier.name,
        "cp_required": tier.cp_required,
        "discount_percent": float(tier.discount_percent),
        "max_discount_amount": (
            float(tier.max_discount_amount) if tier.max_discount_amount is not None else None
        ),
    }


def reward_status(gym, member, per_visit=0):
    """Where a member stands against the coupon rules (for banners and badges)."""
    tiers = list(
        RewardTier.objects.filter(
            gym=gym,
            is_active=True,
            reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT,
        ).order_by("cp_required", "id")
    )
    balance = member.cp_balance
    ready = [t for t in tiers if t.cp_required <= balance]
    waiting = [t for t in tiers if t.cp_required > balance]
    next_tier = None
    if waiting:
        needed = waiting[0].cp_required - balance
        next_tier = {
            **_brief(waiting[0]),
            "cp_needed": needed,
            "visits_needed": math.ceil(needed / per_visit) if per_visit else None,
        }
    return {
        "cp_balance": balance,
        "ready_tier": _brief(ready[-1]) if ready else None,
        "next_tier": next_tier,
    }


# ---------- check-in CP ----------


def award_checkin_cp(*, gym, member, attendance, today):
    """Give the day's CP for one check-in. Call inside the check-in transaction."""
    config = get_config(gym)
    if not config.is_enabled:
        return {"enabled": False}
    cp, promo_title = config.effective_checkin_cp(today)
    row = add_points(
        gym=gym,
        member=member,
        cp_amount=cp,
        source_type=Source.CHECKIN,
        reference_id=f"att-{attendance.pk}",
        note=promo_title or "Daily check-in",
    )
    return {
        "enabled": True,
        "awarded": cp if row else 0,
        "promo_title": promo_title,
        **reward_status(gym, member, cp),
    }


def reverse_checkin_cp(attendance):
    """The owner removed a check-in: take its CP back."""
    earned = PointTransaction.objects.filter(
        gym_id=attendance.gym_id,
        source_type=Source.CHECKIN,
        reference_id=f"att-{attendance.pk}",
    ).first()
    if earned is None:
        return None
    return add_points(
        gym=attendance.gym,
        member=attendance.member,
        cp_amount=-earned.cp_amount,
        source_type=Source.CHECKIN,
        reference_id=f"att-{attendance.pk}-reversal",
        note="Check-in removed",
    )


# ---------- plan bonus (only when fully paid) ----------


def _paid(subscription):
    total = subscription.payments.filter(is_void=False).aggregate(t=Sum("amount"))["t"]
    return total or Decimal("0.00")


def credit_plan_bonus_if_paid(subscription):
    """Credit the plan's bonus CP once, at the moment the dues reach zero."""
    if subscription.bonus_cp <= 0 or subscription.is_cancelled:
        return None
    if not get_config(subscription.gym).is_enabled:
        return None
    if _paid(subscription) < subscription.price:
        return None
    return add_points(
        gym=subscription.gym,
        member=subscription.member,
        cp_amount=subscription.bonus_cp,
        source_type=Source.PLAN_BONUS,
        reference_id=f"sub-{subscription.pk}",
        note=f"{subscription.plan_name} bonus",
    )


def reverse_plan_bonus_if_unpaid(subscription):
    """Take the bonus back if the subscription was cancelled or is no longer fully paid.

    Once reversed it is never given again, even if the member pays again.
    """
    credited = PointTransaction.objects.filter(
        gym_id=subscription.gym_id,
        source_type=Source.PLAN_BONUS,
        reference_id=f"sub-{subscription.pk}",
    ).first()
    if credited is None:
        return None
    if not subscription.is_cancelled and _paid(subscription) >= subscription.price:
        return None
    return add_points(
        gym=subscription.gym,
        member=subscription.member,
        cp_amount=-credited.cp_amount,
        source_type=Source.PLAN_BONUS,
        reference_id=f"sub-{subscription.pk}-reversal",
        note=f"{subscription.plan_name} bonus reversed",
    )


def plan_bonus_credited(subscription):
    row = PointTransaction.objects.filter(
        gym_id=subscription.gym_id,
        source_type=Source.PLAN_BONUS,
        reference_id=f"sub-{subscription.pk}",
    ).first()
    return row.cp_amount if row else 0


# ---------- renewal coupon ----------


def coupon_preview(*, gym, member, plan, tier_id, price):
    """Check a coupon and work out the discount. Changes nothing."""
    if not get_config(gym).is_enabled:
        raise ValidationError({"reward_tier": "CP rewards are switched off."})
    try:
        tier_id = int(tier_id)
    except (TypeError, ValueError):
        raise ValidationError({"reward_tier": "This coupon is not valid."})
    tier = RewardTier.objects.filter(
        gym=gym,
        pk=tier_id,
        is_active=True,
        reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT,
    ).first()
    if tier is None:
        raise ValidationError({"reward_tier": "This coupon is not available."})
    if tier.applicable_plans.exists() and not tier.applicable_plans.filter(pk=plan.pk).exists():
        raise ValidationError({"reward_tier": "This coupon does not apply to the chosen plan."})
    if member.cp_balance < tier.cp_required:
        raise ValidationError(
            {
                "reward_tier": (
                    f"Not enough CP: this coupon needs {tier.cp_required} CP and the "
                    f"member has {member.cp_balance}."
                )
            }
        )
    discount = (price * tier.discount_percent / 100).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    if tier.max_discount_amount is not None:
        discount = min(discount, tier.max_discount_amount)
    discount = min(discount, price)
    if discount <= 0:
        raise ValidationError({"reward_tier": "This coupon gives no discount on this plan."})
    return tier, discount


def spend_coupon_cp(subscription, tier):
    return add_points(
        gym=subscription.gym,
        member=subscription.member,
        cp_amount=-tier.cp_required,
        source_type=Source.RENEWAL_REDEMPTION,
        reference_id=f"sub-{subscription.pk}",
        note=tier.name,
    )


def refund_coupon(subscription):
    """The subscription was cancelled: give back the CP spent on its coupon."""
    if subscription.loyalty_cp_spent <= 0:
        return None
    return add_points(
        gym=subscription.gym,
        member=subscription.member,
        cp_amount=subscription.loyalty_cp_spent,
        source_type=Source.RENEWAL_REDEMPTION,
        reference_id=f"sub-{subscription.pk}-refund",
        note="Coupon refunded (plan cancelled)",
    )
def available_coupons(*, gym, member, plan, price):
    """Coupons that apply to this plan, each marked usable or locked (for the renew form)."""
    if not get_config(gym).is_enabled:
        return []
    tiers = RewardTier.objects.filter(
        gym=gym, is_active=True, reward_type=RewardTier.RewardType.MEMBERSHIP_DISCOUNT
    ).prefetch_related("applicable_plans")
    coupons = []
    for tier in tiers:
        allowed = list(tier.applicable_plans.all())
        if allowed and plan not in allowed:
            continue
        needed = max(0, tier.cp_required - member.cp_balance)
        discount = None
        if needed == 0:
            try:
                _, discount = coupon_preview(
                    gym=gym, member=member, plan=plan, tier_id=tier.pk, price=price
                )
            except ValidationError:
                continue  # this coupon gives no discount on this plan
        coupons.append(
            {
                "id": tier.pk,
                "name": tier.name,
                "cp_required": tier.cp_required,
                "discount_percent": float(tier.discount_percent),
                "usable": needed == 0,
                "cp_needed": needed,
                "discount": str(discount) if discount is not None else None,
            }
        )
    return coupons

