from datetime import timedelta

from rest_framework.decorators import action
from rest_framework.response import Response

from attendance.models import Attendance
from gyms.timeutils import gym_today

WEEKS = 20


def longest_run(days):
    """Longest run of consecutive calendar days in a sorted list of dates."""
    best = run = 0
    previous = None
    for day in days:
        run = run + 1 if previous and (day - previous).days == 1 else 1
        best = max(best, run)
        previous = day
    return best


class MemberActivityMixin:
    """Adds /api/members/<id>/attendance-summary/ to the members API."""

    @action(detail=True, methods=["get"], url_path="attendance-summary")
    def attendance_summary(self, request, pk=None):
        member = self.get_object()  # same gym and trainer rules as the rest of the API
        today = gym_today(request.gym)
        # The grid starts on a Monday, WEEKS weeks back, so every column is a full week.
        start = today - timedelta(days=today.weekday()) - timedelta(weeks=WEEKS - 1)
        days = sorted(
            set(
                Attendance.objects.filter(gym=request.gym, member=member).values_list(
                    "date", flat=True
                )
            )
        )
        return Response(
            {
                "today": today,
                "start": start,
                "weeks": WEEKS,
                "dates": [d for d in days if d >= start],
                "active_days": len(days),
                "max_streak": longest_run(days),
            }
        )