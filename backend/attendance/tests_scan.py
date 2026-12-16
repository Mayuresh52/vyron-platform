from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan

from .models import Attendance
from .tests import make_gym, make_user

SCAN = "/api/attendance/scan/"


class ScanCheckInTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def make_sub(self, member, start_offset=0, days=30):
        start = self.today + timedelta(days=start_offset)
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=self.plan_a,
            plan_name="Monthly",
            price="1500.00",
            start_date=start,
            end_date=start + timedelta(days=days - 1),
        )

    def scan(self, token, client=None):
        return (client or self.client).post(SCAN, {"token": token}, format="json")

    def test_valid_scan_checks_in_and_records_qr_method(self):
        self.make_sub(self.member)
        response = self.scan("GM-" + self.member.qr_token)
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["member"]["id"], self.member.id)
        self.assertEqual(body["membership"]["plan_name"], "Monthly")
        self.assertIn("loyalty", body)
        record = Attendance.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.method, "qr")
        self.assertEqual(record.recorded_by, self.owner_a)
        self.assertFalse(record.was_override)

    def test_prefix_and_letter_case_do_not_matter(self):
        self.make_sub(self.member)
        response = self.scan("gm-" + self.member.qr_token.upper())
        self.assertEqual(response.status_code, 201)

    def test_token_without_prefix_works(self):
        self.make_sub(self.member)
        self.assertEqual(self.scan(self.member.qr_token).status_code, 201)

    def test_second_scan_same_day_is_refused_and_names_the_member(self):
        self.make_sub(self.member)
        self.assertEqual(self.scan(self.member.qr_token).status_code, 201)
        again = self.scan(self.member.qr_token)
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "already_checked_in")
        self.assertEqual(again.json()["member"]["id"], self.member.id)
        self.assertEqual(Attendance.objects.count(), 1)

    def test_expired_plan_is_refused_and_scan_cannot_override(self):
        self.make_sub(self.member, start_offset=-60)
        response = self.scan(self.member.qr_token)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")
        self.assertEqual(response.json()["member"]["id"], self.member.id)
        self.assertEqual(Attendance.objects.count(), 0)

    def test_inactive_member_is_refused(self):
        self.make_sub(self.member)
        self.member.is_active = False
        self.member.save()
        response = self.scan(self.member.qr_token)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "member_inactive")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_pass_from_another_gym_is_not_recognised(self):
        self.make_sub(self.member_b)
        response = self.scan("GM-" + self.member_b.qr_token)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "unknown_pass")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_unknown_and_empty_tokens_are_not_recognised(self):
        for token in ("GM-" + "0" * 24, "GM-", "", "   "):
            response = self.scan(token)
            self.assertEqual(response.status_code, 404, token)
            self.assertEqual(response.json()["code"], "unknown_pass", token)

    def test_missing_token_field_is_not_recognised(self):
        response = self.client.post(SCAN, {}, format="json")
        self.assertEqual(response.status_code, 404)

    def test_receptionist_may_scan(self):
        self.make_sub(self.member)
        user = make_user("desk@example.com", self.gym_a, "receptionist")
        client = APIClient()
        client.force_login(user)
        self.assertEqual(self.scan(self.member.qr_token, client).status_code, 201)

    def test_trainer_and_anonymous_are_blocked(self):
        self.make_sub(self.member)
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        client = APIClient()
        client.force_login(trainer)
        self.assertEqual(self.scan(self.member.qr_token, client).status_code, 403)
        self.assertIn(self.scan(self.member.qr_token, APIClient()).status_code, (401, 403))
        self.assertEqual(Attendance.objects.count(), 0)

    def test_manual_check_in_is_recorded_as_manual(self):
        self.make_sub(self.member)
        response = self.client.post(
            "/api/attendance/", {"member": self.member.id}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Attendance.objects.get().method, "manual")


class MemberTokenTests(TestCase):
    def test_new_members_get_unique_tokens_automatically(self):
        gym = make_gym("Gym A")
        one = Member.objects.create(gym=gym, full_name="One", phone="9000000011")
        two = Member.objects.create(gym=gym, full_name="Two", phone="9000000012")
        self.assertEqual(len(one.qr_token), 24)
        self.assertNotEqual(one.qr_token, two.qr_token)

    def test_token_is_never_sent_in_the_members_api(self):
        gym = make_gym("Gym A")
        owner = make_user("owner@example.com", gym, "owner")
        member = Member.objects.create(gym=gym, full_name="One", phone="9000000011")
        client = APIClient()
        client.force_login(owner)
        listing = client.get("/api/members/")
        detail = client.get(f"/api/members/{member.id}/")
        self.assertNotIn(member.qr_token, listing.content.decode())
        self.assertNotIn(member.qr_token, detail.content.decode())