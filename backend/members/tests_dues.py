from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment
from reports.tests import make_gym, make_user


class MemberDuesTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.today = gym_today(self.gym)
        self.client = APIClient()
        self.client.force_login(make_user("o@example.com", self.gym, "owner"))
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1500.00"
        )

    def member(self, name, phone, paid=None):
        m = Member.objects.create(gym=self.gym, full_name=name, phone=phone)
        if paid is None:
            return m, None
        sub = MemberSubscription.objects.create(
            gym=self.gym, member=m, plan=self.plan, plan_name="Monthly", price="1500.00",
            start_date=self.today, end_date=self.today + timedelta(days=29),
        )
        if paid:
            Payment.objects.create(
                gym=self.gym, member=m, subscription=sub, amount=paid,
                method="cash", paid_on=self.today,
            )
        return m, sub

    def rows(self, query=""):
        data = self.client.get(f"/api/members/?{query}").json()["results"]
        return {r["full_name"]: r for r in data}

    def test_pending_due_matches_the_payments_rule(self):
        self.member("Owes", "9000000001", paid="500.00")
        self.member("Paid", "9000000002", paid="1500.00")
        self.member("NoPlan", "9000000003")
        rows = self.rows()
        self.assertEqual(Decimal(str(rows["Owes"]["pending_due"])), Decimal("1000.00"))
        self.assertEqual(Decimal(str(rows["Paid"]["pending_due"])), Decimal("0.00"))
        self.assertEqual(Decimal(str(rows["NoPlan"]["pending_due"])), Decimal("0.00"))

    def test_has_dues_filter(self):
        self.member("Owes", "9000000001", paid="500.00")
        self.member("Unpaid", "9000000004", paid="")
        self.member("Paid", "9000000002", paid="1500.00")
        self.assertEqual(sorted(self.rows("has_dues=true")), ["Owes", "Unpaid"])

    def test_void_payment_does_not_reduce_the_due(self):
        m, sub = self.member("Voided", "9000000005", paid="1500.00")
        Payment.objects.filter(subscription=sub).update(is_void=True)
        self.assertEqual(sorted(self.rows("has_dues=true")), ["Voided"])
        self.assertEqual(
            Decimal(str(self.rows()["Voided"]["pending_due"])), Decimal("1500.00")
        )