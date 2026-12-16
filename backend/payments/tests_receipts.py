from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.models import Gym
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment, Receipt
from reports.tests import make_gym, make_user


class ReceiptTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner)
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.sub = MemberSubscription.objects.create(
            gym=self.gym_a, member=self.member, plan=plan, plan_name="Monthly",
            price="1500.00", start_date=self.today,
            end_date=self.today + timedelta(days=29),
        )

    def pay(self, amount):
        return Payment.objects.create(
            gym=self.gym_a, member=self.member, subscription=self.sub,
            amount=amount, method="upi", paid_on=self.today,
        )

    def test_payment_gets_a_numbered_receipt_automatically(self):
        first = self.pay("500.00")
        second = self.pay("100.00")
        self.assertEqual(first.receipt.code, "RC-0001")
        self.assertEqual(second.receipt.code, "RC-0002")

    def test_numbers_are_counted_per_gym(self):
        self.pay("500.00")
        other = Member.objects.create(gym=self.gym_b, full_name="B", phone="9000000001")
        p = Payment.objects.create(
            gym=self.gym_b, member=other, amount="100.00", method="cash",
            paid_on=self.today,
        )
        self.assertEqual(p.receipt.code, "RC-0001")

    def test_api_payment_returns_receipt_fields(self):
        response = self.client.post(
            "/api/payments/",
            {
                "member": self.member.id,
                "subscription": self.sub.id,
                "amount": "500.00",
                "method": "cash",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["receipt_number"], "RC-0001")
        self.assertGreaterEqual(len(body["receipt_token"]), 20)

    def test_public_receipt_needs_no_login_and_hides_contact_details(self):
        payment = self.pay("500.00")
        body = APIClient().get(f"/api/receipts/{payment.receipt.token}/").json()
        self.assertEqual(body["number"], "RC-0001")
        self.assertEqual(body["member_name"], "Rahul Patil")
        self.assertEqual(body["gym"]["name"], "Gym A")
        self.assertEqual(Decimal(body["amount"]), Decimal("500.00"))
        self.assertNotIn("9876543210", str(body))

    def test_balance_is_as_of_that_payment(self):
        first = self.pay("500.00")
        second = self.pay("1000.00")
        client = APIClient()
        one = client.get(f"/api/receipts/{first.receipt.token}/").json()
        two = client.get(f"/api/receipts/{second.receipt.token}/").json()
        self.assertEqual(Decimal(one["plan"]["balance_due"]), Decimal("1000.00"))
        self.assertEqual(Decimal(two["plan"]["balance_due"]), Decimal("0.00"))

    def test_unknown_token_is_404(self):
        self.assertEqual(APIClient().get("/api/receipts/not-a-real-token/").status_code, 404)

    def test_void_payment_shows_as_void(self):
        payment = self.pay("500.00")
        Payment.objects.filter(pk=payment.pk).update(is_void=True)
        body = APIClient().get(f"/api/receipts/{payment.receipt.token}/").json()
        self.assertTrue(body["is_void"])

    def test_staff_endpoint_creates_receipt_for_an_old_payment(self):
        payment = self.pay("500.00")
        Receipt.objects.filter(payment=payment).delete()
        response = self.client.get(f"/api/payments/{payment.id}/receipt/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["number"], "RC-0001")
        self.assertIn("/receipt/", response.json()["url"])

    def test_other_gym_cannot_use_the_receipt_action(self):
        payment = self.pay("500.00")
        self.client.force_login(make_user("owner-b@example.com", self.gym_b, "owner"))
        self.assertEqual(self.client.get(f"/api/payments/{payment.id}/receipt/").status_code, 404)

    def test_trainer_cannot_use_the_receipt_action(self):
        payment = self.pay("500.00")
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(f"/api/payments/{payment.id}/receipt/").status_code, 403)


class GstReceiptTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner)
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )

    def pay(self, amount):
        return Payment.objects.create(
            gym=self.gym_a, member=self.member, amount=amount,
            method="cash", paid_on=self.today,
        )

    def set_gst(self, rate, number="27ABCDE1234F1Z5"):
        Gym.objects.filter(pk=self.gym_a.pk).update(gst_rate=rate, gst_number=number)

    def public(self, payment):
        return APIClient().get(f"/api/receipts/{payment.receipt.token}/").json()

    def test_no_gst_rate_means_no_tax_block(self):
        body = self.public(self.pay("500.00"))
        self.assertIsNone(body["tax"])

    def test_inclusive_gst_is_split_out(self):
        self.set_gst("18.00")
        tax = self.public(self.pay("1180.00"))["tax"]
        self.assertEqual(Decimal(tax["taxable_value"]), Decimal("1000.00"))
        self.assertEqual(Decimal(tax["gst_amount"]), Decimal("180.00"))
        self.assertEqual(Decimal(tax["rate"]), Decimal("18.00"))
        self.assertEqual(tax["gst_number"], "27ABCDE1234F1Z5")

    def test_rounding_is_half_up_and_adds_back_to_the_amount(self):
        self.set_gst("18.00")
        tax = self.public(self.pay("500.00"))["tax"]
        self.assertEqual(Decimal(str(tax["taxable_value"])), Decimal("423.73"))
        self.assertEqual(Decimal(str(tax["gst_amount"])), Decimal("76.27"))

    def test_old_receipt_keeps_its_rate_when_settings_change(self):
        self.set_gst("18.00")
        old = self.pay("1180.00")
        self.set_gst("0.00", number="")
        self.assertEqual(Decimal(self.public(old)["tax"]["gst_amount"]), Decimal("180.00"))
        self.assertIsNone(self.public(self.pay("500.00"))["tax"])

    def test_owner_sets_rate_and_other_gym_is_untouched(self):
        response = self.client.patch("/api/gym/", {"gst_rate": "18.00"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.gym_a.refresh_from_db()
        self.gym_b.refresh_from_db()
        self.assertEqual(self.gym_a.gst_rate, Decimal("18.00"))
        self.assertEqual(self.gym_b.gst_rate, Decimal("0.00"))

    def test_rate_must_be_between_0_and_40(self):
        for bad in ("-1", "50"):
            response = self.client.patch("/api/gym/", {"gst_rate": bad}, format="json")
            self.assertEqual(response.status_code, 400)

    def test_receptionist_cannot_change_the_rate(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        response = self.client.patch("/api/gym/", {"gst_rate": "18.00"}, format="json")
        self.assertEqual(response.status_code, 403)
