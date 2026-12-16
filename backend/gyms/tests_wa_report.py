from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from members.models import Member
from memberships.models import MembershipPlan, MemberSubscription

from .models import Gym
from .wa_log import WhatsAppMessageLog
from .wa_report import wa_log_payload


class LogReportTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="Gym A")
        self.other = Gym.objects.create(name="Gym B")
        self.count = 0

    def add_log(self, gym, name="Rahul Patil"):
        self.count += 1
        member = Member.objects.create(
            gym=gym, full_name=name, phone=f"98000000{self.count:02d}"
        )
        plan, _ = MembershipPlan.objects.get_or_create(
            gym=gym,
            name="Monthly",
            defaults={"duration_days": 30, "price": Decimal("1000.00")},
        )
        end = date(2026, 12, 1)
        sub = MemberSubscription.objects.create(
            gym=gym,
            member=member,
            plan=plan,
            plan_name="Monthly",
            price=Decimal("1000.00"),
            start_date=end - timedelta(days=29),
            end_date=end,
        )
        return WhatsAppMessageLog.objects.create(
            gym=gym,
            member=member,
            subscription=sub,
            kind="expired",
            phone=member.phone,
            text=f"Hi {name}",
        )

    def test_empty_log(self):
        data = wa_log_payload(self.gym)
        self.assertEqual(data["month_count"], 0)
        self.assertEqual(data["total_count"], 0)
        self.assertEqual(data["month_cost_utility"], "0.00")
        self.assertEqual(data["month_cost_marketing"], "0.00")
        self.assertEqual(data["rows"], [])

    def test_counts_and_estimated_costs(self):
        self.add_log(self.gym)
        self.add_log(self.gym)
        data = wa_log_payload(self.gym)
        self.assertEqual(data["month_count"], 2)
        self.assertEqual(data["total_count"], 2)
        # 2 x 0.115 x 1.18 and 2 x 0.8631 x 1.18
        self.assertEqual(data["month_cost_utility"], "0.27")
        self.assertEqual(data["month_cost_marketing"], "2.04")

    def test_row_content(self):
        self.add_log(self.gym, name="Vishal Birajdar")
        row = wa_log_payload(self.gym)["rows"][0]
        self.assertEqual(row["member_name"], "Vishal Birajdar")
        self.assertEqual(row["status"], "dry_run")
        self.assertEqual(row["kind"], "expired")
        self.assertEqual(row["text"], "Hi Vishal Birajdar")

    def test_other_gym_is_not_counted_or_listed(self):
        self.add_log(self.other, name="Other Gym Member")
        self.add_log(self.gym)
        data = wa_log_payload(self.gym)
        self.assertEqual(data["total_count"], 1)
        self.assertEqual([r["member_name"] for r in data["rows"]], ["Rahul Patil"])

    def test_newest_first_and_limit(self):
        self.add_log(self.gym)
        self.add_log(self.gym)
        last = self.add_log(self.gym)
        data = wa_log_payload(self.gym, limit=2)
        self.assertEqual(len(data["rows"]), 2)
        self.assertEqual(data["rows"][0]["id"], last.id)
        self.assertEqual(data["total_count"], 3)

    def test_old_messages_are_not_in_this_months_count(self):
        log = self.add_log(self.gym)
        WhatsAppMessageLog.objects.filter(pk=log.pk).update(
            created_at=timezone.now() - timedelta(days=62)
        )
        data = wa_log_payload(self.gym)
        self.assertEqual(data["month_count"], 0)
        self.assertEqual(data["total_count"], 1)