from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.models import Gym
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan

from .models import Attendance
from .tests import make_gym, make_user

URL = "/api/attendance/"
SCAN = "/api/attendance/scan/"


class Base(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="Basic", duration_days=30, price="1000.00"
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

    def set_gym(self, gym, **fields):
        Gym.objects.filter(pk=gym.pk).update(**fields)
        gym.refresh_from_db()

    def make_sub(self, member, ended_days_ago=-29):
        """Negative = still running. 1 means the plan ended yesterday."""
        end = self.today - timedelta(days=ended_days_ago)
        plan = self.plan_a if member.gym_id == self.gym_a.id else self.plan_b
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            start_date=end - timedelta(days=29),
            end_date=end,
        )

    def checkin(self, member, client=None, **extra):
        data = {"member": member.id}
        data.update(extra)
        return (client or self.client).post(URL, data, format="json")

    def scan(self, token, client=None):
        return (client or self.client).post(SCAN, {"token": token}, format="json")


class ExpiryRuleTests(Base):
    def setUp(self):
        super().setUp()
        self.set_gym(self.gym_a, grace_days=10)

    def test_expired_yesterday_needs_an_override(self):
        self.make_sub(self.member, ended_days_ago=1)
        refused = self.checkin(self.member)
        self.assertEqual(refused.status_code, 409)
        self.assertEqual(refused.json()["code"], "no_active_subscription")
        self.assertEqual(Attendance.objects.count(), 0)

        admitted = self.checkin(self.member, override=True)
        self.assertEqual(admitted.status_code, 201)
        self.assertTrue(admitted.json()["was_override"])

    def test_ten_days_after_expiry_can_still_be_overridden(self):
        self.make_sub(self.member, ended_days_ago=10)
        self.assertEqual(self.checkin(self.member, override=True).status_code, 201)

    def test_eleven_days_after_expiry_is_refused_even_with_override(self):
        self.make_sub(self.member, ended_days_ago=11)
        for extra in ({}, {"override": True}):
            response = self.checkin(self.member, **extra)
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json()["code"], "plan_expired")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_member_who_never_had_a_plan_cannot_be_overridden(self):
        response = self.checkin(self.member, override=True)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_grace_of_zero_days_allows_no_override(self):
        self.set_gym(self.gym_a, grace_days=0)
        self.make_sub(self.member, ended_days_ago=1)
        response = self.checkin(self.member, override=True)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")

    def test_each_gym_uses_its_own_grace_period(self):
        self.set_gym(self.gym_b, grace_days=3)
        self.make_sub(self.member, ended_days_ago=5)
        self.make_sub(self.member_b, ended_days_ago=5)
        # Gym A allows 10 days: admitted. Gym B allows 3: refused.
        self.assertEqual(self.checkin(self.member, override=True).status_code, 201)
        client_b = APIClient()
        client_b.force_login(self.owner_b)
        response = self.checkin(self.member_b, client=client_b, override=True)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")

    def test_receptionist_cannot_override_past_the_grace_period(self):
        self.make_sub(self.member, ended_days_ago=11)
        desk = APIClient()
        desk.force_login(make_user("desk@example.com", self.gym_a, "receptionist"))
        response = self.checkin(self.member, client=desk, override=True)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "plan_expired")

    def test_scan_never_overrides_even_inside_the_grace_period(self):
        self.make_sub(self.member, ended_days_ago=2)
        response = self.scan("GM-" + self.member.qr_token)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "no_active_subscription")
        self.assertEqual(Attendance.objects.count(), 0)


class CardScanTests(Base):
    def setUp(self):
        super().setUp()
        self.member.card_number = "04A1B2C3"
        self.member.save()
        self.member_b.card_number = "BBB111"
        self.member_b.save()

    def turn_on(self):
        self.set_gym(self.gym_a, card_checkin_enabled=True)

    def test_card_scan_is_refused_while_the_switch_is_off(self):
        self.make_sub(self.member)
        response = self.scan("04A1B2C3")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "card_mode_off")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_card_scan_checks_in_and_records_the_card_method(self):
        self.turn_on()
        self.make_sub(self.member)
        response = self.scan("04A1B2C3")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["member"]["id"], self.member.id)
        record = Attendance.objects.get()
        self.assertEqual(record.method, "card")
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.recorded_by, self.owner_a)
        self.assertFalse(record.was_override)

    def test_card_letter_case_does_not_matter(self):
        self.turn_on()
        self.make_sub(self.member)
        self.assertEqual(self.scan("04a1b2c3").status_code, 201)

    def test_unknown_card_is_not_recognised(self):
        self.turn_on()
        response = self.scan("NOSUCHCARD")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "unknown_pass")

    def test_card_from_another_gym_is_not_recognised(self):
        self.turn_on()
        self.make_sub(self.member_b)
        response = self.scan("BBB111")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(Attendance.objects.count(), 0)

    def test_same_card_number_in_two_gyms_finds_only_this_gyms_member(self):
        self.member_b.card_number = "04A1B2C3"
        self.member_b.save()
        self.turn_on()
        self.make_sub(self.member)
        response = self.scan("04A1B2C3")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["member"]["id"], self.member.id)

    def test_qr_pass_still_works_while_card_mode_is_off(self):
        self.make_sub(self.member)
        self.assertEqual(self.scan("GM-" + self.member.qr_token).status_code, 201)
        self.assertEqual(Attendance.objects.get().method, "qr")

    def test_expired_card_holder_follows_the_expiry_rule(self):
        self.turn_on()
        self.set_gym(self.gym_a, grace_days=10)
        self.make_sub(self.member, ended_days_ago=3)
        inside = self.scan("04A1B2C3")
        self.assertEqual(inside.status_code, 409)
        self.assertEqual(inside.json()["code"], "no_active_subscription")
        self.assertEqual(inside.json()["member"]["id"], self.member.id)

        member2 = Member.objects.create(
            gym=self.gym_a, full_name="Old Timer", phone="9111111111", card_number="OLD1"
        )
        self.make_sub(member2, ended_days_ago=30)
        past = self.scan("OLD1")
        self.assertEqual(past.status_code, 409)
        self.assertEqual(past.json()["code"], "plan_expired")
        self.assertEqual(Attendance.objects.count(), 0)

    def test_second_card_scan_same_day_is_refused(self):
        self.turn_on()
        self.make_sub(self.member)
        self.assertEqual(self.scan("04A1B2C3").status_code, 201)
        again = self.scan("04A1B2C3")
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "already_checked_in")

    def test_trainer_and_anonymous_cannot_scan_cards(self):
        self.turn_on()
        self.make_sub(self.member)
        trainer = APIClient()
        trainer.force_login(make_user("trainer@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.scan("04A1B2C3", trainer).status_code, 403)
        self.assertIn(self.scan("04A1B2C3", APIClient()).status_code, (401, 403))
        self.assertEqual(Attendance.objects.count(), 0)


class CardAssignmentTests(Base):
    def patch_member(self, member, value, client=None):
        return (client or self.client).patch(
            f"/api/members/{member.id}/", {"card_number": value}, format="json"
        )

    def test_assigning_a_card_cleans_and_saves_it(self):
        response = self.patch_member(self.member, "  04a1b2  ")
        self.assertEqual(response.status_code, 200)
        self.member.refresh_from_db()
        self.assertEqual(self.member.card_number, "04A1B2")
        self.assertEqual(response.json()["card_number"], "04A1B2")

    def test_blank_card_clears_it_and_many_members_may_have_none(self):
        self.patch_member(self.member, "ABC1")
        self.assertEqual(self.patch_member(self.member, "").status_code, 200)
        self.member.refresh_from_db()
        self.assertIsNone(self.member.card_number)
        other = Member.objects.create(gym=self.gym_a, full_name="Other", phone="9222222221")
        self.assertIsNone(other.card_number)

    def test_a_card_cannot_belong_to_two_members_in_one_gym(self):
        other = Member.objects.create(gym=self.gym_a, full_name="Other", phone="9222222221")
        self.patch_member(other, "DUP1")
        response = self.patch_member(self.member, "dup1")
        self.assertEqual(response.status_code, 400)
        self.assertIn("card_number", response.json())
        self.assertIn("Other", str(response.json()["card_number"]))

    def test_the_same_card_number_may_exist_in_another_gym(self):
        self.patch_member(self.member, "SHARED1")
        client_b = APIClient()
        client_b.force_login(self.owner_b)
        self.assertEqual(self.patch_member(self.member_b, "SHARED1", client_b).status_code, 200)

    def test_bad_characters_are_rejected(self):
        for value in ("12 34!", "A" * 21, "ab-cd"):
            response = self.patch_member(self.member, value)
            self.assertEqual(response.status_code, 400, value)

    def test_cannot_assign_a_card_to_another_gyms_member(self):
        response = self.patch_member(self.member_b, "HACK1")
        self.assertEqual(response.status_code, 404)
        self.member_b.refresh_from_db()
        self.assertIsNone(self.member_b.card_number)


class CardSwitchTests(Base):
    def test_switch_is_off_by_default(self):
        self.assertFalse(self.client.get("/api/gym/").json()["card_checkin_enabled"])

    def test_owner_can_switch_card_check_in_on_and_off(self):
        on = self.client.patch("/api/gym/", {"card_checkin_enabled": True}, format="json")
        self.assertEqual(on.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertTrue(self.gym_a.card_checkin_enabled)
        self.client.patch("/api/gym/", {"card_checkin_enabled": False}, format="json")
        self.gym_a.refresh_from_db()
        self.assertFalse(self.gym_a.card_checkin_enabled)

    def test_switching_one_gym_does_not_touch_the_other(self):
        self.client.patch("/api/gym/", {"card_checkin_enabled": True}, format="json")
        self.gym_b.refresh_from_db()
        self.assertFalse(self.gym_b.card_checkin_enabled)

    def test_receptionist_cannot_change_the_switch(self):
        desk = APIClient()
        desk.force_login(make_user("desk@example.com", self.gym_a, "receptionist"))
        response = desk.patch("/api/gym/", {"card_checkin_enabled": True}, format="json")
        self.assertEqual(response.status_code, 403)
        self.gym_a.refresh_from_db()
        self.assertFalse(self.gym_a.card_checkin_enabled)