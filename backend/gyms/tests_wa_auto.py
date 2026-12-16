from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase

from members.models import Member
from memberships.models import MembershipPlan, MemberSubscription

from .models import Gym
from .wa_auto import dry_run_expired, whatsapp_number
from .wa_log import WhatsAppMessageLog

TODAY = date(2026, 12, 10)
YESTERDAY = TODAY - timedelta(days=1)


def turn_on(gym):
    gym.auto_wa_enabled = True
    gym.auto_wa_expired = True
    gym.save()


class ExpiredDryRunTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="TNS")
        turn_on(self.gym)
        self.count = 0

    def member(self, gym=None, phone=None, name="Rahul Patil"):
        self.count += 1
        return Member.objects.create(
            gym=gym or self.gym,
            full_name=name,
            phone=phone or f"98000000{self.count:02d}",
        )

    def sub(self, member, end, cancelled=False, start=None):
        plan, _ = MembershipPlan.objects.get_or_create(
            gym=member.gym,
            name="Monthly",
            defaults={"duration_days": 30, "price": Decimal("1000.00")},
        )
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=plan,
            plan_name="Monthly",
            price=Decimal("1000.00"),
            start_date=start or end - timedelta(days=29),
            end_date=end,
            is_cancelled=cancelled,
        )

    def test_expired_yesterday_is_logged_with_the_filled_message(self):
        m = self.member(phone="9822189548")
        self.sub(m, YESTERDAY)
        result = dry_run_expired(self.gym, today=TODAY)
        self.assertEqual(len(result["new"]), 1)
        log = result["new"][0]
        self.assertEqual(log.phone, "919822189548")
        self.assertEqual(log.status, "dry_run")
        self.assertIn("Rahul Patil", log.text)
        self.assertIn("Monthly", log.text)
        self.assertIn("TNS", log.text)
        self.assertIn("09-12-2026", log.text)

    def test_running_twice_logs_only_once(self):
        self.sub(self.member(), YESTERDAY)
        first = dry_run_expired(self.gym, today=TODAY)
        second = dry_run_expired(self.gym, today=TODAY)
        self.assertEqual(len(first["new"]), 1)
        self.assertEqual(len(second["new"]), 0)
        self.assertEqual(second["already"], 1)
        self.assertEqual(WhatsAppMessageLog.objects.count(), 1)

    def test_active_plan_is_not_messaged(self):
        self.sub(self.member(), TODAY + timedelta(days=5))
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])

    def test_plan_that_expired_long_ago_is_not_messaged(self):
        self.sub(self.member(), TODAY - timedelta(days=10))
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])

    def test_member_who_renewed_is_not_messaged(self):
        m = self.member()
        self.sub(m, YESTERDAY)
        self.sub(m, TODAY + timedelta(days=29), start=TODAY)
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])

    def test_cancelled_plan_is_ignored(self):
        self.sub(self.member(), YESTERDAY, cancelled=True)
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])

    def test_inactive_member_is_ignored(self):
        m = self.member()
        self.sub(m, YESTERDAY)
        m.is_active = False
        m.save()
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])

    def test_nothing_happens_while_switches_are_off(self):
        self.sub(self.member(), YESTERDAY)
        self.gym.auto_wa_expired = False
        self.gym.save()
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])
        self.gym.auto_wa_expired = True
        self.gym.auto_wa_enabled = False
        self.gym.save()
        self.assertEqual(dry_run_expired(self.gym, today=TODAY)["new"], [])
        self.assertEqual(WhatsAppMessageLog.objects.count(), 0)

    def test_invalid_phone_is_skipped_and_counted(self):
        self.sub(self.member(phone="12345"), YESTERDAY)
        result = dry_run_expired(self.gym, today=TODAY)
        self.assertEqual(result["new"], [])
        self.assertEqual(result["no_phone"], 1)

    def test_owner_wording_is_used(self):
        self.gym.wa_templates = {"expired": "Hello {member_name}, come back to {gym_name}!"}
        self.gym.save()
        self.sub(self.member(), YESTERDAY)
        log = dry_run_expired(self.gym, today=TODAY)["new"][0]
        self.assertEqual(log.text, "Hello Rahul Patil, come back to TNS!")

    def test_other_gym_is_not_touched(self):
        other = Gym.objects.create(name="Other Gym")  # switches off
        self.sub(self.member(gym=other), YESTERDAY)
        self.sub(self.member(), YESTERDAY)
        result = dry_run_expired(self.gym, today=TODAY)
        self.assertEqual(len(result["new"]), 1)
        self.assertEqual(result["new"][0].gym_id, self.gym.id)
        self.assertEqual(dry_run_expired(other, today=TODAY)["new"], [])
        self.assertEqual(WhatsAppMessageLog.objects.filter(gym=other).count(), 0)

    def test_phone_numbers(self):
        self.assertEqual(whatsapp_number("98221 89548"), "919822189548")
        self.assertEqual(whatsapp_number("+91 98221-89548"), "919822189548")
        self.assertEqual(whatsapp_number("09822189548"), "919822189548")
        self.assertEqual(whatsapp_number("12345"), "")
        self.assertEqual(whatsapp_number(""), "")