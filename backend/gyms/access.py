"""Who may do what, in one place.

Every switch the owner can change is listed in PERMISSIONS. DEFAULTS says what
each role gets until the owner changes something. The owner always has
everything. Settings, staff, import/export and this access screen stay
owner-only and are not switches.
"""

from .models import GymMembership

Role = GymMembership.Role

PERMISSIONS = [
    {"key": "check_in", "label": "Check members in", "group": "Front desk", "risky": False},
    {"key": "add_members", "label": "Add and renew members", "group": "Front desk", "risky": False},
    {"key": "manage_plans", "label": "Manage plans and assign trainers", "group": "Front desk", "risky": False},
    {"key": "send_whatsapp", "label": "Send WhatsApp reminders", "group": "Front desk", "risky": False},
    {"key": "view_payments", "label": "See payments and dues", "group": "Money", "risky": False},
    {"key": "collect_payments", "label": "Collect payments and send receipts", "group": "Money", "risky": False},
    {"key": "void_payments", "label": "Void payments and cancel plans", "group": "Money", "risky": True},
    {"key": "view_revenue", "label": "See revenue and statistics", "group": "Money", "risky": True},
    {"key": "build_workouts", "label": "Build workout plans", "group": "Training", "risky": False},
]

# What each role gets before the owner changes anything (matches the old fixed table).
DEFAULTS = {
    "receptionist": {
        "check_in", "add_members", "manage_plans", "send_whatsapp",
        "view_payments", "collect_payments",
    },
    "trainer": {"build_workouts"},
}

EDITABLE_ROLES = ("receptionist", "trainer")

# Trainers see only their assigned members, so they can never hold the money switches.
TRAINER_LOCKED = {"view_payments", "collect_payments", "void_payments", "view_revenue"}


def role_has(gym, role, key):
    """True if this role may use this switch in this gym."""
    if role == Role.OWNER:
        return True
    if role == Role.TRAINER and key in TRAINER_LOCKED:
        return False
    overrides = (gym.role_permissions or {}).get(role, {})
    if key in overrides:
        return bool(overrides[key])
    return key in DEFAULTS.get(role, ())


def effective_permissions(gym, role):
    """List of switch keys this role has right now."""
    return [p["key"] for p in PERMISSIONS if role_has(gym, role, p["key"])]


def clean_role_permissions(value):
    """Check what the owner sent and keep only switches that differ from the defaults."""
    if not isinstance(value, dict):
        raise ValueError("Access settings must be an object.")
    known = {p["key"] for p in PERMISSIONS}
    clean = {}
    for role, switches in value.items():
        if role not in EDITABLE_ROLES:
            raise ValueError(f"Role '{role}' cannot be changed.")
        if not isinstance(switches, dict):
            raise ValueError("Each role needs a set of switches.")
        changed = {}
        for key, on in switches.items():
            if key not in known:
                raise ValueError(f"Unknown permission '{key}'.")
            if role == "trainer" and key in TRAINER_LOCKED:
                continue
            if not isinstance(on, bool):
                raise ValueError("Each switch must be true or false.")
            if on != (key in DEFAULTS[role]):
                changed[key] = on
        if changed:
            clean[role] = changed
    return clean


def catalog_payload():
    """What the Settings screen needs to draw the switches."""
    return {
        "permissions": PERMISSIONS,
        "defaults": {role: sorted(keys) for role, keys in DEFAULTS.items()},
        "trainer_locked": sorted(TRAINER_LOCKED),
    }