from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from attendance.models import Attendance
from gyms.timeutils import gym_today
from reports.tests import make_gym, make_user

from .activity import longest_run
from .models import Member


class AttendanceSummaryTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.today = gym_today(self.gym_a)
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def add(self, *days_ago):
        for n in days_ago:
            Attendance.objects.create(
                gym=self.gym_a, member=self.member, date=self.today - timedelta(days=n)
            )

    def summary(self):
        response = self.client.get(f"/api/members/{self.member.id}/attendance-summary/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_counts_active_days_and_longest_streak(self):
        # 3 days in a row ending today, one lone day, and one very old day.
        self.add(0, 1, 2, 5, 400)
        body = self.summary()
        self.assertEqual(body["active_days"], 5)
        self.assertEqual(body["max_streak"], 3)
        self.assertEqual(body["today"], self.today.isoformat())
        # The grid only lists days inside its window; the old day is not there.
        self.assertEqual(len(body["dates"]), 4)
        self.assertIn(self.today.isoformat(), body["dates"])

    def test_member_without_check_ins(self):
        body = self.summary()
        self.assertEqual(body["active_days"], 0)
        self.assertEqual(body["max_streak"], 0)
        self.assertEqual(body["dates"], [])

    def test_window_is_twenty_full_weeks_starting_on_a_monday(self):
        body = self.summary()
        start = self.today - timedelta(days=self.today.weekday() + 19 * 7)
        self.assertEqual(body["start"], start.isoformat())
        self.assertEqual(start.weekday(), 0)
        self.assertEqual(body["weeks"], 20)

    def test_other_gyms_owner_cannot_see_it(self):
        self.add(0)
        self.client.force_login(self.owner_b)
        response = self.client.get(f"/api/members/{self.member.id}/attendance-summary/")
        self.assertEqual(response.status_code, 404)

    def test_other_gyms_check_ins_are_not_counted(self):
        Attendance.objects.create(
            gym=self.gym_b,
            member=Member.objects.create(gym=self.gym_b, full_name="B", phone="9000000009"),
            date=self.today,
        )
        self.assertEqual(self.summary()["active_days"], 0)


class LongestRunTests(TestCase):
    def test_longest_run(self):
        from datetime import date

        d = date(2026, 12, 1)
        self.assertEqual(longest_run([]), 0)
        self.assertEqual(longest_run([d]), 1)
        days = [d, d + timedelta(days=1), d + timedelta(days=3), d + timedelta(days=4), d + timedelta(days=5)]
        self.assertEqual(longest_run(days), 3)