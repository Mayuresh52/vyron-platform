from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user


class OverpaymentTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1000.00"
        )
        self.member = Member.objects.create(
            gym=self.gym, full_name="M1", phone="9876543301"
        )
        today = gym_today(self.gym)
        self.sub = MemberSubscription.objects.create(
            gym=self.gym,
            member=self.member,
            plan=self.plan,
            plan_name="Monthly",
            price="1000.00",
            start_date=today,
            end_date=today + timedelta(days=29),
        )
        self.client = APIClient()
        self.client.force_login(self.owner)

    def pay(self, amount, linked=True):
        body = {"member": self.member.id, "amount": str(amount), "method": "cash"}
        if linked:
            body["subscription"] = self.sub.id
        return self.client.post("/api/payments/", body, format="json")

    def test_paying_exactly_the_price_is_allowed(self):
        self.assertEqual(self.pay(1000).status_code, 201)

    def test_paying_more_than_the_price_is_refused(self):
        resp = self.pay(10000)
        self.assertEqual(resp.status_code, 400)
        self.assertIn("amount", resp.json())

    def test_partial_then_exactly_the_rest_is_allowed(self):
        self.assertEqual(self.pay(400).status_code, 201)
        self.assertEqual(self.pay(600).status_code, 201)

    def test_partial_then_more_than_the_rest_is_refused(self):
        self.assertEqual(self.pay(400).status_code, 201)
        self.assertEqual(self.pay(601).status_code, 400)

    def test_a_fully_paid_plan_takes_no_more_payments(self):
        self.assertEqual(self.pay(1000).status_code, 201)
        resp = self.pay(1)
        self.assertEqual(resp.status_code, 400)
        self.assertIn("amount", resp.json())

    def test_voiding_a_payment_makes_room_again(self):
        first = self.pay(1000)
        self.assertEqual(first.status_code, 201)
        void = self.client.post(
            f"/api/payments/{first.json()['id']}/void/",
            {"reason": "entered by mistake"},
            format="json",
        )
        self.assertEqual(void.status_code, 200)
        self.assertEqual(self.pay(1000).status_code, 201)

    def test_a_payment_not_linked_to_a_plan_is_not_limited(self):
        self.assertEqual(self.pay(5000, linked=False).status_code, 201)

    def test_add_member_refuses_a_payment_above_the_plan_price(self):
        resp = self.client.post(
            "/api/members/register/",
            {
                "member": {"full_name": "New One", "phone": "9876543399"},
                "plan": self.plan.id,
                "payment": {"amount": "10000", "method": "cash"},
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertFalse(Member.objects.filter(phone="9876543399").exists())

    def test_add_member_accepts_a_payment_equal_to_the_price(self):
        resp = self.client.post(
            "/api/members/register/",
            {
                "member": {"full_name": "New Two", "phone": "9876543398"},
                "plan": self.plan.id,
                "payment": {"amount": "1000", "method": "cash"},
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 201)