from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Max, Sum

from gyms.models import Gym

from .models import Payment, Receipt


def ensure_receipt(payment):
    """Return the payment's receipt, creating it with the gym's next number if needed."""
    existing = Receipt.objects.filter(payment=payment).first()
    if existing:
        return existing
    with transaction.atomic():
        # Locking the gym row keeps numbers unique when two payments land together.
        gym = Gym.objects.select_for_update().get(pk=payment.gym_id)
        existing = Receipt.objects.filter(payment=payment).first()
        if existing:
            return existing
        last = (
            Receipt.objects.filter(gym_id=payment.gym_id).aggregate(m=Max("number"))["m"]
            or 0
        )
        return Receipt.objects.create(
            gym_id=payment.gym_id,
            payment=payment,
            number=last + 1,
            gst_rate=gym.gst_rate,
            gst_number=gym.gst_number,
        )


def receipt_url(receipt):
    """The link a client can open (needs FRONTEND_URL to be the public address)."""
    return f"{settings.FRONTEND_URL.rstrip('/')}/receipt/{receipt.token}"


def tax_breakdown(receipt):
    """GST split of the amount paid, treating the price as GST-inclusive.

    Returns None when the gym had no GST rate when this receipt was made.
    """
    rate = Decimal(str(receipt.gst_rate or 0))
    if rate <= 0:
        return None
    amount = Decimal(str(receipt.payment.amount))
    taxable = (amount * 100 / (100 + rate)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    return {
        "rate": rate,
        "taxable_value": taxable,
        "gst_amount": amount - taxable,
        "gst_number": receipt.gst_number,
    }


def receipt_details(receipt):
    """Everything the receipt page shows. No phone, email or internal ids."""
    payment = receipt.payment
    gym = receipt.gym
    sub = payment.subscription

    plan = None
    if sub:
        # Balance as of THIS payment, so an old receipt never changes later.
        paid = Payment.objects.filter(
            subscription=sub, is_void=False, id__lte=payment.id
        ).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        net_price = Decimal(str(sub.price))  # already after any CP coupon
        discount = Decimal(str(sub.loyalty_discount or 0))
        plan = {
            "name": sub.plan_name,
            "price": net_price,
            "list_price": net_price + discount,
            "loyalty_discount": discount,
            "loyalty_cp_spent": sub.loyalty_cp_spent,
            "start_date": sub.start_date.isoformat(),
            "end_date": sub.end_date.isoformat(),
            "balance_due": max(net_price - paid, Decimal("0.00")),
        }

    return {
        "number": receipt.code,
        "date": payment.paid_on.isoformat(),
        "is_void": payment.is_void,
        "amount": payment.amount,
        "method": payment.method,
        "method_label": payment.get_method_display(),
        "reference": payment.reference,
        "member_name": payment.member.full_name,
        "plan": plan,
        "tax": tax_breakdown(receipt),
        "gym": {
            "name": gym.name,
            "address": ", ".join(p for p in (gym.address, gym.city, gym.state) if p),
            "contact_phone": gym.contact_phone,
            "logo_url": gym.logo.url if gym.logo else None,
        },
        "message": (
            f"Thank you for choosing {gym.name}. Your fitness journey starts today, "
            "and we are proud to have you with us."
        ),
    }