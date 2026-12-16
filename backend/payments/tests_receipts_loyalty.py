from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.emails import build_receipt_email
from payments.models import Payment
from reports.tests import make_gym


class CouponReceiptTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.today = gym_today(self.gym)
        self.member = Member.objects.create(
            gym=self.gym, full_name="Rahul Patil", phone="9876543210"
        )
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price=Decimal("1500.00")
        )

    def make_sub(self, price, discount=Decimal("0.00"), cp_spent=0):
        return MemberSubscription.objects.create(
            gym=self.gym,
            member=self.member,
            plan=self.plan,
            plan_name="Monthly",
            price=price,
            loyalty_discount=discount,
            loyalty_cp_spent=cp_spent,
            start_date=self.today,
            end_date=self.today + timedelta(days=29),
        )

    def pay(self, sub, amount):
        return Payment.objects.create(
            gym=self.gym,
            member=self.member,
            subscription=sub,
            amount=Decimal(amount),
            method="cash",
            paid_on=self.today,
        )

    def public(self, payment):
        return APIClient().get(f"/api/receipts/{payment.receipt.token}/").json()

    def test_receipt_shows_list_price_discount_and_net_price(self):
        sub = self.make_sub(Decimal("1350.00"), Decimal("150.00"), 100)
        plan = self.public(self.pay(sub, "500.00"))["plan"]
        self.assertEqual(Decimal(plan["list_price"]), Decimal("1500.00"))
        self.assertEqual(Decimal(plan["loyalty_discount"]), Decimal("150.00"))
        self.assertEqual(plan["loyalty_cp_spent"], 100)
        self.assertEqual(Decimal(plan["price"]), Decimal("1350.00"))
        # The balance works from the net price.
        self.assertEqual(Decimal(plan["balance_due"]), Decimal("850.00"))

    def test_receipt_without_a_coupon_has_no_discount(self):
        sub = self.make_sub(Decimal("1500.00"))
        plan = self.public(self.pay(sub, "500.00"))["plan"]
        self.assertEqual(Decimal(plan["loyalty_discount"]), Decimal("0"))
        self.assertEqual(Decimal(plan["list_price"]), Decimal(plan["price"]))

    def test_email_lists_the_coupon_lines(self):
        sub = self.make_sub(Decimal("1350.00"), Decimal("150.00"), 100)
        payment = self.pay(sub, "500.00")
        _, text, html = build_receipt_email(payment.receipt)
        self.assertIn("List price: ₹1,500.00", text)
        self.assertIn("CP coupon (100 CP used): -₹150.00", text)
        self.assertIn("Price after coupon: ₹1,350.00", text)
        self.assertIn("CP coupon", html)

    def test_email_without_a_coupon_has_no_coupon_lines(self):
        sub = self.make_sub(Decimal("1500.00"))
        payment = self.pay(sub, "500.00")
        _, text, _ = build_receipt_email(payment.receipt)
        self.assertNotIn("CP coupon", text)
        self.assertNotIn("List price", text)