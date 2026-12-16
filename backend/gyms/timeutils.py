#milestone 3
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "Asia/Kolkata"


def gym_today(gym):
    """Today's date in the gym's own timezone (not the server's)."""
    gym_settings = getattr(gym, "settings", None)
    name = gym_settings.timezone if gym_settings else DEFAULT_TIMEZONE
    try:
        zone = ZoneInfo(name)
    except ZoneInfoNotFoundError:
        zone = ZoneInfo(DEFAULT_TIMEZONE)
    return datetime.now(zone).date()