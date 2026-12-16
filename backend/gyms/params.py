from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError


def date_param(request, name):
    """Read ?name=YYYY-MM-DD. A malformed date is a 400, never silently ignored."""
    raw = request.query_params.get(name)
    if not raw:
        return None
    try:
        value = parse_date(raw)
    except ValueError:
        value = None
    if value is None:
        raise ValidationError({name: "Use the format YYYY-MM-DD."})
    return value