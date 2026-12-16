from datetime import timedelta
from unittest.mock import patch

from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan

from .models import Attendance

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/attendance/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name, timezone="Asia/Kolkata"):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym, timezone=timezone)
    return gym


class AttendanceTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_c = Member.objects.create(
            gym=self.gym_a, full_name="Amit Sharma", phone="9876543211"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def make_sub(self, member, start_offset=0, days=30, **kwargs):
        start = self.today + timedelta(days=start_offset)
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=self.plan_a,
            plan_name="Monthly",
            price="1500.00",
            start_date=start,
            end_date=start + timedelta(days=days - 1),
            **kwargs,
        )

    def checkin(self, member=None, **extra):
        data = {"member": (member or self.member_a).id}
        data.update(extra)
        return self.client.post(URL, data, format="json")

    def test_check_in_records_attendance(self):
        self.make_sub(self.member_a)
        response = self.checkin()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["date"], self.day(0))
        self.assertEqual(body["member_name"], "Rahul Patil")
        self.assertFalse(body["was_override"])
        self.assertEqual(body["membership"]["plan_name"], "Monthly")
        self.assertEqual(body["membership"]["end_date"], self.day(29))
        self.assertEqual(body["membership"]["days_left"], 29)
        record = Attendance.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.recorded_by, self.owner_a)

    def test_second_check_in_same_day_is_refused(self):
        self.make_sub(self.member_a)
        self.assertEqual(self.checkin().status_code, 201)
        again = self.checkin()
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "already_checked_in")
        self.assertEqual(Attendance.objects.count(), 1)

    def test_member_can_check_in_again_on_a_new_day(self):
        self.make_sub(self.member_a)
        Attendance.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            date=self.today - timedelta(days=1),
        )
        self.assertEqual(self.checkin().status_code, 201)
        self.assertEqual(Attendance.objects.count(), 2)

    def test_no_active_subscription_is_refused(self):
        response = self.checkin()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_expired_upcoming_and_cancelled_subscriptions_are_refused(self):
        cases = {
            "expired": {"start_offset": -60, "days": 30},  # ended 31 days ago
            "upcoming": {"start_offset": 5, "days": 30},
            "cancelled": {"start_offset": 0, "days": 30, "is_cancelled": True},
        }
        for index, (label, kwargs) in enumerate(cases.items()):
            member = Member.objects.create(
                gym=self.gym_a, full_name=label, phone=f"90000000{index}0"
            )
            self.make_sub(member, **kwargs)
            response = self.checkin(member)
            self.assertEqual(response.status_code, 409, label)
            self.assertEqual(response.json()["code"], "plan_expired", label)
        self.assertEqual(Attendance.objects.count(), 0)

    def test_override_admits_and_is_flagged(self):
        Gym.objects.filter(pk=self.gym_a.pk).update(grace_days=10)
        self.gym_a.refresh_from_db()
        self.make_sub(self.member_a, start_offset=-35)  # ended 6 days ago
        response = self.checkin(override=True)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["was_override"])
        self.assertIsNone(response.json()["membership"])
        self.assertTrue(Attendance.objects.get().was_override)

    def test_override_is_not_flagged_when_subscription_is_active(self):
        self.make_sub(self.member_a)
        response = self.checkin(override=True)
        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.json()["was_override"])

    def test_deactivated_member_is_refused_even_with_override(self):
        self.member_a.is_active = False
        self.member_a.save()
        response = self.checkin(override=True)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "member_inactive")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_cannot_check_in_other_gyms_member(self):
        response = self.checkin(self.member_b, override=True)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Attendance.objects.count(), 0)

    def test_other_gyms_attendance_is_invisible(self):
        mine = Attendance.objects.create(gym=self.gym_a, member=self.member_a, date=self.today)
        theirs = Attendance.objects.create(gym=self.gym_b, member=self.member_b, date=self.today)
        listed = self.client.get(URL).json()["results"]
        self.assertEqual([r["id"] for r in listed], [mine.id])
        self.assertEqual(self.client.get(f"{URL}{theirs.id}/").status_code, 404)

    def test_cannot_delete_other_gyms_attendance(self):
        theirs = Attendance.objects.create(gym=self.gym_b, member=self.member_b, date=self.today)
        self.assertEqual(self.client.delete(f"{URL}{theirs.id}/").status_code, 404)
        self.assertTrue(Attendance.objects.filter(pk=theirs.pk).exists())

    def test_only_owner_can_remove_a_check_in(self):
        self.make_sub(self.member_a)
        record_id = self.checkin().json()["id"]
        url = f"{URL}{record_id}/"

        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.client.delete(url).status_code, 403)
        self.assertTrue(Attendance.objects.filter(pk=record_id).exists())

        self.client.force_login(self.owner_a)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(Attendance.objects.filter(pk=record_id).exists())
        # After a correction, the right person can check in again.
        self.assertEqual(self.checkin().status_code, 201)

    def test_server_controls_protected_fields(self):
        self.make_sub(self.member_a)
        response = self.checkin(
            date="2000-01-01",
            checked_in_at="2000-01-01T00:00:00Z",
            was_override=True,
            gym=self.gym_b.id,
            recorded_by=self.owner_b.id,
        )
        self.assertEqual(response.status_code, 201)
        record = Attendance.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.recorded_by, self.owner_a)
        self.assertEqual(record.date, self.today)
        self.assertNotEqual(record.checked_in_at.year, 2000)
        self.assertFalse(record.was_override)

    def test_filters(self):
        a1 = Attendance.objects.create(gym=self.gym_a, member=self.member_a, date=self.today)
        a2 = Attendance.objects.create(
            gym=self.gym_a, member=self.member_a, date=self.today - timedelta(days=5)
        )
        a3 = Attendance.objects.create(
            gym=self.gym_a, member=self.member_c, date=self.today - timedelta(days=5)
        )

        def ids(**params):
            results = self.client.get(URL, params).json()["results"]
            return {r["id"] for r in results}

        self.assertEqual(ids(member=self.member_a.id), {a1.id, a2.id})
        self.assertEqual(ids(date=self.day(-5)), {a2.id, a3.id})
        self.assertEqual(ids(date_from=self.day(-1)), {a1.id})
        self.assertEqual(ids(date_from=self.day(-10), date_to=self.day(-2)), {a2.id, a3.id})
        self.assertEqual(self.client.get(URL, {"date": "yesterday"}).status_code, 400)

    def test_database_race_gives_clean_409(self):
        self.make_sub(self.member_a)
        with patch.object(Attendance.objects, "create", side_effect=IntegrityError("dup")):
            response = self.checkin()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "already_checked_in")

    def test_database_enforces_one_check_in_per_day(self):
        Attendance.objects.create(gym=self.gym_a, member=self.member_a, date=self.today)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Attendance.objects.create(
                    gym=self.gym_a, member=self.member_a, date=self.today
                )

    def test_receptionist_can_check_in_and_trainer_cannot(self):
        self.make_sub(self.member_a)
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.checkin().status_code, 201)

        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertEqual(self.checkin(self.member_c, override=True).status_code, 403)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_check_in_date_uses_the_gyms_own_timezone(self):
        east = make_gym("East", "Pacific/Kiritimati")  # UTC+14
        owner_e = make_user("owner-e@example.com", east, "owner")
        member_e = Member.objects.create(gym=east, full_name="East Member", phone="9222222222")
        local_today = gym_today(east)
        MemberSubscription.objects.create(
            gym=east,
            member=member_e,
            plan=self.plan_a,
            plan_name="Monthly",
            price="1500.00",
            start_date=local_today,
            end_date=local_today + timedelta(days=29),
        )
        self.client.force_login(owner_e)
        response = self.checkin(member_e)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["date"], local_today.isoformat())