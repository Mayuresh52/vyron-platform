from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from attendance.models import Attendance
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment
from reports.tests import make_gym, make_user

URL = "/api/reports/statistics/"


class StatisticsTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Stat Gym A")
        self.gym_b = make_gym("Stat Gym B")
        self.owner = make_user("stat-owner-a@example.com", self.gym_a, "owner")
        self.reception = make_user("stat-desk-a@example.com", self.gym_a, "receptionist")
        self.owner_b = make_user("stat-owner-b@example.com", self.gym_b, "owner")
        self.today = gym_today(self.gym_a)
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price=Decimal("1000.00")
        )
        self.client = APIClient()
        self.client.force_login(self.owner)

    def day(self, offset):
        return self.today + timedelta(days=offset)

    def member(self, name, phone, gym=None):
        return Member.objects.create(gym=gym or self.gym_a, full_name=name, phone=phone)

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=self.gym_a,
            member=member,
            plan=self.plan,
            plan_name="Monthly",
            price=Decimal("1000.00"),
            start_date=self.day(start),
            end_date=self.day(end),
            is_cancelled=cancelled,
            created_by=self.owner,
        )

    def get(self, **params):
        return self.client.get(URL, params)

    def wide(self, **extra):
        return self.get(
            date_from=self.day(-100).isoformat(), date_to=self.day(0).isoformat(), **extra
        )

    # ---- access and validation

    def test_only_the_owner_can_read_it(self):
        self.assertEqual(self.get().status_code, 200)
        self.client.force_login(self.reception)
        self.assertEqual(self.get().status_code, 403)
        self.client.logout()
        self.assertIn(self.get().status_code, (401, 403))

    def test_bad_group_and_reversed_dates_are_400(self):
        self.assertEqual(self.get(group="year").status_code, 400)
        response = self.get(
            date_from=self.day(0).isoformat(), date_to=self.day(-1).isoformat()
        )
        self.assertEqual(response.status_code, 400)

    # ---- numbers

    def test_new_members_and_members_at_start(self):
        old = self.member("Old", "9000000001")
        Member.objects.filter(pk=old.pk).update(
            created_at=timezone.now() - timedelta(days=200)
        )
        self.member("New One", "9000000002")
        self.member("New Two", "9000000003")
        body = self.wide().json()
        self.assertEqual(body["new_members"]["total"], 2)
        self.assertEqual(body["new_members"]["members_at_start"], 1)
        self.assertEqual(sum(r["new_members"] for r in body["by_period"]), 2)

    def test_plans_renewals_and_renewal_rate(self):
        m1 = self.member("One", "9000000011")
        m2 = self.member("Two", "9000000012")
        self.sub(m1, -90, -61)  # ended, then renewed by the next plan
        self.sub(m1, -60, -31)  # ended, never renewed
        self.sub(m2, -20, 10)  # still running
        self.sub(m2, -5, 20, cancelled=True)  # cancelled plans never count
        body = self.wide().json()
        self.assertEqual(body["plans"], {"first_purchases": 2, "renewals": 1})
        self.assertEqual(
            body["renewal"], {"ended": 2, "renewed": 1, "churned": 1, "rate": 50.0}
        )

    def test_renewal_rate_is_null_when_nothing_ended(self):
        self.assertIsNone(self.wide().json()["renewal"]["rate"])

    def test_peak_hours_use_the_gym_timezone(self):
        tz = ZoneInfo(self.gym_a.settings.timezone)
        for i, (hour, minute) in enumerate([(7, 30), (7, 45), (18, 10)]):
            member = self.member(f"Visitor {i}", f"90000001{i:02d}")
            visit = Attendance.objects.create(
                gym=self.gym_a, member=member, date=self.day(0), recorded_by=self.owner
            )
            Attendance.objects.filter(pk=visit.pk).update(
                checked_in_at=datetime.combine(self.day(0), time(hour, minute), tzinfo=tz)
            )
        hours = {r["hour"]: r["count"] for r in self.wide().json()["peak_hours"]}
        self.assertEqual(len(hours), 24)
        self.assertEqual(hours[7], 2)
        self.assertEqual(hours[18], 1)
        self.assertEqual(hours[12], 0)

    def test_average_revenue_per_paying_member_ignores_void(self):
        m1 = self.member("Payer One", "9000000021")
        m2 = self.member("Payer Two", "9000000022")
        for member, amount, void in [(m1, "1000.00", False), (m1, "500.00", False),
                                     (m2, "500.00", False), (m2, "9999.00", True)]:
            Payment.objects.create(
                gym=self.gym_a, member=member, amount=amount, method="cash",
                paid_on=self.day(0), is_void=void,
            )
        revenue = self.wide().json()["revenue"]
        self.assertEqual(Decimal(revenue["total"]), Decimal("2000.00"))
        self.assertEqual(revenue["paying_members"], 2)
        self.assertEqual(Decimal(revenue["avg_per_paying_member"]), Decimal("1000.00"))

    # ---- gym A must never see gym B

    def test_other_gyms_data_is_never_counted(self):
        other = self.member("Other", "9000000031", gym=self.gym_b)
        Payment.objects.create(
            gym=self.gym_b, member=other, amount="777.00", method="cash", paid_on=self.day(0)
        )
        other_visit = Attendance.objects.create(
            gym=self.gym_b, member=other, date=self.day(0), recorded_by=self.owner_b
        )
        body = self.wide().json()
        self.assertEqual(body["new_members"]["total"], 0)
        self.assertEqual(Decimal(body["revenue"]["total"]), Decimal("0.00"))
        self.assertEqual(sum(r["count"] for r in body["peak_hours"]), 0)
        self.assertIsNotNone(other_visit.pk)