from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment
from reports.tests import make_gym, make_user


class ExtraStatisticsTests(TestCase):
    URL = "/api/reports/statistics/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}"
        )

    def sub(self, member, start, end, price="1500.00", cancelled=False):
        plan = self.plan if member.gym == self.gym_a else self.plan_b
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=plan, plan_name="Monthly",
            price=price, is_cancelled=cancelled,
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
        )

    def pay(self, member, amount, sub=None, offset=0, void=False):
        return Payment.objects.create(
            gym=member.gym, member=member, subscription=sub, amount=amount,
            method="cash", paid_on=self.today + timedelta(days=offset), is_void=void,
        )

    def body(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_retention(self):
        kept, lost, no_plan, old = (self.member(n) for n in range(1, 5))
        self.sub(kept, -35, 10)    # running at the start and now
        self.sub(lost, -35, -5)    # running at the start, over now
        self.sub(old, -60, -40)    # not running at the start
        retention = self.body()["retention"]
        self.assertEqual(retention["members_at_start"], 2)
        self.assertEqual(retention["retained"], 1)
        self.assertEqual(retention["lost"], 1)
        self.assertEqual(retention["rate"], 50.0)

    def test_collection_rate(self):
        a, b, c, d = (self.member(n) for n in range(1, 5))
        sub_a = self.sub(a, -10, 19, price="1000.00")
        sub_b = self.sub(b, -5, 24, price="500.00")
        sub_c = self.sub(c, -40, -11, price="800.00")       # started before the range
        sub_d = self.sub(d, -3, 26, price="700.00", cancelled=True)
        self.pay(a, "600.00", sub=sub_a)
        self.pay(a, "300.00", sub=sub_a, void=True)          # void never counts
        self.pay(b, "700.00", sub=sub_b)                     # overpaid: counts as 500
        self.pay(c, "800.00", sub=sub_c)
        collection = self.body()["collection"]
        self.assertEqual(Decimal(str(collection["billed"])), Decimal("1500.00"))
        self.assertEqual(Decimal(str(collection["collected"])), Decimal("1100.00"))
        self.assertEqual(Decimal(str(collection["outstanding"])), Decimal("400.00"))
        self.assertEqual(collection["rate"], 73.3)

    def test_membership_growth(self):
        gone, renewed, running = (self.member(n) for n in range(1, 4))
        self.sub(gone, -33, -3)                 # ended in the range, nothing after
        self.sub(renewed, -33, -3)
        self.sub(renewed, -2, 27)               # renewed
        self.sub(running, -5, 24)
        growth = self.body()["membership_growth"]
        self.assertEqual(growth["new_members"], 3)
        self.assertEqual(growth["lost_members"], 1)
        self.assertEqual(growth["net"], 2)

    def test_revenue_growth_against_previous_period(self):
        m = self.member(1)
        self.pay(m, "300.00", offset=0)
        self.pay(m, "200.00", offset=-40)       # falls in the previous 30 days
        growth = self.body()["revenue_growth"]
        self.assertEqual(Decimal(str(growth["previous_total"])), Decimal("200.00"))
        self.assertEqual(growth["percent"], 50.0)

    def test_no_previous_revenue_gives_no_percentage(self):
        self.pay(self.member(1), "300.00", offset=0)
        growth = self.body()["revenue_growth"]
        self.assertIsNone(growth["percent"])
        self.assertEqual(Decimal(str(growth["previous_total"])), Decimal("0.00"))

    def test_other_gyms_are_never_counted(self):
        other = self.member(1, gym=self.gym_b)
        self.sub(other, -3, 26, price="999.00")
        self.pay(other, "999.00", offset=0)
        body = self.body()
        self.assertEqual(Decimal(str(body["collection"]["billed"])), Decimal("0.00"))
        self.assertIsNone(body["collection"]["rate"])
        self.assertEqual(body["retention"]["members_at_start"], 0)
        self.assertEqual(body["membership_growth"]["new_members"], 0)
        self.assertIsNone(body["revenue_growth"]["percent"])
def test_plan_breakdown_and_weekday_hours(self):
        m1 = self.member(1)
        m2 = self.member(2)
        quarterly = MembershipPlan.objects.create(
            gym=self.gym_a, name="Quarterly", duration_days=90, price="4000.00"
        )
        s1 = self.sub(m1, -5, 24, price="1500.00")
        s2 = MemberSubscription.objects.create(
            gym=self.gym_a,
            member=m2,
            plan=quarterly,
            plan_name="Quarterly",
            price=Decimal("4000.00"),
            start_date=self.today - timedelta(days=2),
            end_date=self.today + timedelta(days=87),
        )
        self.pay(m1, "1500.00", sub=s1)
        self.pay(m2, "3000.00", sub=s2)
        self.pay(m2, "1000.00", sub=s2, void=True)

        body = self.body()
        plans = {p["plan_name"]: p for p in body["plan_breakdown"]}
        self.assertEqual(Decimal(str(plans["Quarterly"]["collected"])), Decimal("3000.00"))
        self.assertEqual(Decimal(str(plans["Monthly"]["collected"])), Decimal("1500.00"))
        self.assertEqual(len(body["weekday_hours"]), 7)
        self.assertEqual(len(body["weekday_hours"][0]), 24)        