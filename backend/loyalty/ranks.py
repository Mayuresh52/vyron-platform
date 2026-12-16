from .models import PointTransaction

Source = PointTransaction.SourceType

# Rank lines, in total CP a member has EARNED (spending CP never lowers a rank).
# Change the numbers here and everything else follows.
RANKS = [
    ("bronze", "Bronze", 600),
    ("silver", "Silver", 1000),
    ("gold", "Gold", 1500),
    ("platinum", "Platinum", 2200),
    ("diamond", "Diamond", 3000),
    ("heroic", "Heroic", 4500),
    ("grandmaster", "Grandmaster", 7000),
]

# Same sources as the "Total CP issued" card, so the numbers always agree.
EARN_SOURCES = [Source.CHECKIN, Source.PLAN_BONUS, Source.MANUAL_ADJUSTMENT]


def rank_info(earned):
    """Return (current_rank, next_rank). Either can be None."""
    current = None
    upcoming = None
    for key, name, cp in RANKS:
        if earned >= cp:
            current = {"key": key, "name": name, "cp_required": cp}
        else:
            upcoming = {"key": key, "name": name, "cp_required": cp, "cp_needed": cp - earned}
            break
    return current, upcoming


def ladder():
    return [{"key": key, "name": name, "cp_required": cp} for key, name, cp in RANKS]