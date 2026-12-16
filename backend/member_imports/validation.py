from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email

from members.models import Member
from members.phone import PHONE_PATTERN, clean_phone
from memberships.models import MembershipPlan

GENDERS = {"male": "male", "m": "male", "female": "female", "f": "female", "other": "other"}
METHODS = {
    "cash": "cash",
    "upi": "upi",
    "bank transfer": "bank_transfer",
    "bank_transfer": "bank_transfer",
    "bank": "bank_transfer",
}
DATE_FORMATS = ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y")
DATE_HINT = "a date such as 2026-11-30 or 30-11-2026"
MAX_AMOUNT = Decimal("100000000")
MAX_FUTURE_DAYS = 365


def _blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


def _text(value):
    return "" if value is None else str(value).strip()


def _phone_text(value):
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return "" if value is None else str(value).strip()


def _parse_date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = _text(value)
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _parse_amount(value):
    text = str(value) if isinstance(value, (int, float)) else _text(value).replace(",", "")
    try:
        amount = Decimal(text)
    except InvalidOperation:
        return None
    return amount if amount.is_finite() else None


def _person(record, today, errors):
    full_name = _text(record.get("full_name"))
    if not full_name:
        errors.append("full_name is required.")
    elif len(full_name) > 150:
        errors.append("full_name is longer than 150 characters.")

    phone_raw = _phone_text(record.get("phone"))
    phone = clean_phone(phone_raw)
    if not phone:
        errors.append("phone is required.")
    elif not PHONE_PATTERN.match(phone):
        errors.append(f"phone '{phone_raw}' is not a valid phone number.")

    email = _text(record.get("email"))
    if email:
        try:
            if len(email) > 254:
                raise DjangoValidationError("too long")
            validate_email(email)
        except DjangoValidationError:
            errors.append(f"email '{email}' is not valid.")

    gender = ""
    gender_raw = _text(record.get("gender")).casefold()
    if gender_raw:
        gender = GENDERS.get(gender_raw, "")
        if not gender:
            errors.append("gender must be male, female or other.")

    dob = ""
    if not _blank(record.get("date_of_birth")):
        parsed = _parse_date(record.get("date_of_birth"))
        if parsed is None:
            errors.append(f"date_of_birth must be {DATE_HINT}.")
        elif parsed > today:
            errors.append("date_of_birth cannot be in the future.")
        else:
            dob = parsed.isoformat()

    address = _text(record.get("address"))
    if len(address) > 255:
        errors.append("address is longer than 255 characters.")
    emergency = _text(record.get("emergency_contact"))
    if len(emergency) > 150:
        errors.append("emergency_contact is longer than 150 characters.")

    return {
        "full_name": full_name,
        "phone": phone,
        "email": email,
        "gender": gender,
        "date_of_birth": dob,
        "address": address,
        "emergency_contact": emergency,
    }


def _membership(record, plans, today, errors, warnings):
    """Return (subscription_or_None, parsed_start_date_or_None, matched_plan_or_None)."""
    plan_name = _text(record.get("membership_plan"))
    start_raw, end_raw = record.get("start_date"), record.get("end_date")
    errors_before = len(errors)

    plan = None
    if plan_name:
        plan = plans.get(plan_name.casefold())
        if plan is None:
            errors.append(f"membership_plan '{plan_name}' does not match any active plan in your gym.")

    start = end = None
    if not _blank(start_raw):
        start = _parse_date(start_raw)
        if start is None:
            errors.append(f"start_date must be {DATE_HINT}.")
        elif start > today + timedelta(days=MAX_FUTURE_DAYS):
            errors.append(f"start_date cannot be more than {MAX_FUTURE_DAYS} days in the future.")

    if not _blank(end_raw):
        end = _parse_date(end_raw)
        if end is None:
            errors.append(f"end_date must be {DATE_HINT}.")
    if start and end and end < start:
        errors.append("end_date is before start_date.")

    subscription = None
    clean = len(errors) == errors_before
    if plan and start and clean:
        subscription = {
            "plan": plan,
            "start": start,
            "end": end or start + timedelta(days=plan.duration_days - 1),
        }
    elif clean and (plan_name or not _blank(start_raw) or not _blank(end_raw)):
        warnings.append("Membership not created: both membership_plan and start_date are needed.")
    return subscription, start, plan


def _payment(record, start, plan, today, errors):
    raw = record.get("amount_paid")
    if _blank(raw):
        return None
    amount = _parse_amount(raw)
    if amount is None:
        errors.append("amount_paid must be a number.")
        return None
    if amount < 0:
        errors.append("amount_paid cannot be negative.")
        return None
    if amount == 0:
        return None
    if amount.as_tuple().exponent < -2:
        errors.append("amount_paid can have at most 2 decimal places.")
        return None
    if amount >= MAX_AMOUNT:
        errors.append("amount_paid is too large.")
        return None
    if plan is not None and amount > plan.price:
        errors.append(f"amount_paid ({amount}) cannot exceed the plan price ({plan.price}).")
        return None

    method = METHODS.get(_text(record.get("payment_method")).casefold())
    if method is None:
        errors.append("payment_method must be cash, upi or bank transfer when amount_paid is given.")
    if start is None and _blank(record.get("start_date")):
        errors.append("start_date is needed with amount_paid (it is used as the payment date).")
    if method is None or start is None:
        return None
    return {"amount": amount, "method": method, "paid_on": min(start, today)}


def validate_rows(gym, rows, today):
    """Check every row. Nothing is written to the database here."""
    existing = dict(
        Member.objects.filter(gym=gym).values_list("phone", "full_name")
    )
    plans = {p.name.casefold(): p for p in MembershipPlan.objects.filter(gym=gym, is_active=True)}
    seen_in_file = {}
    results = []

    for row_number, record in rows:
        errors, warnings = [], []
        person = _person(record, today, errors)
        subscription, start, plan = _membership(record, plans, today, errors, warnings)
        payment = _payment(record, start, plan, today, errors)

        status = "invalid" if errors else "valid"
        if status == "valid":
            phone = person["phone"]
            if phone in existing:
                status = "duplicate"
                errors.append(
                    f"A member with this phone already exists in your gym ({existing[phone]}). "
                    "It will not be changed."
                )
            elif phone in seen_in_file:
                status = "duplicate"
                errors.append(
                    f"This phone number already appears in row {seen_in_file[phone]} of this file."
                )
            else:
                seen_in_file[phone] = row_number

        data = dict(person)
        data.update(
            plan_id=subscription["plan"].id if subscription else None,
            plan_name=subscription["plan"].name if subscription else "",
            start_date=subscription["start"].isoformat() if subscription else "",
            end_date=subscription["end"].isoformat() if subscription else "",
            amount=str(payment["amount"]) if payment else "",
            method=payment["method"] if payment else "",
            paid_on=payment["paid_on"].isoformat() if payment else "",
        )
        results.append(
            {
                "row": row_number,
                "status": status,
                "errors": errors,
                "warnings": warnings,
                "data": data,
            }
        )
    return results