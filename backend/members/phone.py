import re

# One definition of "a valid phone number", shared by the member API and the
# bulk import, so the two can never disagree.
#
# This app is for gyms in India: a valid number is a 10-digit mobile number that
# starts with 6, 7, 8 or 9. A leading +91, 91 or 0 is removed first, so every
# member is stored in ONE form and the same person cannot be added twice.
PHONE_PATTERN = re.compile(r"^[6-9]\d{9}$")
_SEPARATORS = re.compile(r"[\s\-()]")
_COUNTRY_PREFIX = re.compile(r"^(?:\+91|91|0)(?=\d{10}$)")


def clean_phone(value):
    """'+91 98765-43210' and '098765 43210' both become '9876543210'."""
    text = _SEPARATORS.sub("", value or "")
    return _COUNTRY_PREFIX.sub("", text)