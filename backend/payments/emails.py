import logging
from datetime import date
from email.utils import formataddr
from urllib.parse import urlparse

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils import timezone
from django.utils.html import escape

from .models import Receipt
from .receipts import receipt_details, receipt_url

logger = logging.getLogger(__name__)


def _fmt_date(iso):
    return date.fromisoformat(iso).strftime("%d-%m-%Y")


def _link_is_public():
    """A link only helps the member if FRONTEND_URL is a real public address."""
    host = urlparse(settings.FRONTEND_URL).hostname or ""
    return host not in ("", "localhost", "127.0.0.1")


def build_receipt_email(receipt):
    """Return (subject, plain_text, html) for one receipt."""
    d = receipt_details(receipt)
    gym_name = d["gym"]["name"]
    amount = f"\u20b9{d['amount']:,.2f}"

    lines = [
        ("Receipt", d["number"]),
        ("Date", _fmt_date(d["date"])),
        ("Member", d["member_name"]),
        ("Amount paid", amount),
        ("Method", d["method_label"]),
    ]
    if d["reference"]:
        lines.append(("Reference", d["reference"]))
    if d["plan"]:
        plan = d["plan"]
        lines.append(("Plan", plan["name"]))
        if plan["loyalty_discount"] > 0:
            lines.append(("List price", f"\u20b9{plan['list_price']:,.2f}"))
            lines.append(
                (
                    f"CP coupon ({plan['loyalty_cp_spent']} CP used)",
                    f"-\u20b9{plan['loyalty_discount']:,.2f}",
                )
            )
            lines.append(("Price after coupon", f"\u20b9{plan['price']:,.2f}"))
        lines.append(
            (
                "Valid",
                f"{_fmt_date(plan['start_date'])} to {_fmt_date(plan['end_date'])}",
            )
        )
        lines.append(("Balance due", f"\u20b9{plan['balance_due']:,.2f}"))

    if d["tax"]:
        tax = d["tax"]
        rate_text = f"{tax['rate']:.2f}".rstrip("0").rstrip(".")
        lines.append(("Taxable value", f"\u20b9{tax['taxable_value']:,.2f}"))
        lines.append((f"GST @ {rate_text}% (included)", f"\u20b9{tax['gst_amount']:,.2f}"))
        if tax["gst_number"]:
            lines.append(("GST number", tax["gst_number"]))

    link = receipt_url(receipt) if _link_is_public() else None

    # Plain-text version
    text = f"{gym_name}\n\n"
    text += "\n".join(f"{label}: {value}" for label, value in lines)
    text += f"\n\n{d['message']}\n"
    if link:
        text += f"\nView or print your receipt: {link}\n"

    # HTML version. Everything typed by people is escaped.
    rows = "".join(
        f"<tr><td style='padding:4px 12px 4px 0;color:#64748b'>{escape(label)}</td>"
        f"<td style='padding:4px 0'><b>{escape(str(value))}</b></td></tr>"
        for label, value in lines
    )
    html = (
        "<div style='font-family:Arial,sans-serif;max-width:480px'>"
        f"<h2 style='margin:0 0 12px'>{escape(gym_name)}</h2>"
        f"<table style='font-size:14px'>{rows}</table>"
        f"<p style='margin-top:16px'>{escape(d['message'])}</p>"
    )
    if link:
        html += f"<p><a href='{escape(link)}'>View or print your receipt</a></p>"
    html += "</div>"

    subject = f"Receipt {d['number']} from {gym_name}"
    return subject, text, html


def send_receipt_email(receipt, to_email=None):
    """Email a receipt. Returns True if sent, False if there was nothing to send.

    Errors from the mail server are NOT caught here; the caller decides.
    """
    payment = receipt.payment
    to = to_email or getattr(payment.member or payment.received_by, "email", "")
    if not to or payment.is_void:
        return False

    subject, text, html = build_receipt_email(receipt)
    gym_name = " ".join(receipt.gym.name.split())  # no line breaks in a header
    message = EmailMultiAlternatives(
        subject=subject,
        body=text,
        from_email=formataddr((gym_name, settings.DEFAULT_FROM_EMAIL)),
        to=[to],
    )
    message.attach_alternative(html, "text/html")
    message.send()

    Receipt.objects.filter(pk=receipt.pk).update(emailed_at=timezone.now())
    return True


def email_new_receipt(receipt_id):
    """Automatic send after a payment is saved. Never raises."""
    if not (settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD):
        return  # no Gmail sender configured, so do nothing
    try:
        receipt = Receipt.objects.select_related("payment__member", "gym").get(
            pk=receipt_id
        )
        send_receipt_email(receipt)  # does nothing if the member has no email
    except Exception:
        logger.exception("Could not email receipt %s", receipt_id)