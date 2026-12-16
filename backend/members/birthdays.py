import calendar

from django.db.models import Q

from gyms.timeutils import gym_today


def born_today(queryset, request, force=False):
    """?birthday=today: members whose birthday is today in the gym's time zone.

    force=True skips the URL check (the pill counts use it).
    """
    if not force and request.query_params.get("birthday") != "today":
        return queryset
    today = gym_today(request.gym)
    match = Q(date_of_birth__month=today.month, date_of_birth__day=today.day)
    # Born on 29 Feb: celebrate on 28 Feb in years that have no 29 Feb.
    if today.month == 2 and today.day == 28 and not calendar.isleap(today.year):
        match |= Q(date_of_birth__month=2, date_of_birth__day=29)
    return queryset.filter(match)