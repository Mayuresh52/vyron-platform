from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.emails import send_receipt_email
from payments.models import Payment
from reports.tests import make_gym, make_user

# A fake Gmail sender, so these tests behave the same on every computer.
SENDER = dict(
    EMAIL_HOST_USER="sender@example.com",
    EMAIL_HOST_PASSWORD="not-a-real-password",
    DEFAULT_FROM_EMAIL="sender@example.com",
)


@override_settings(**SENDER)
class ReceiptEmailTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.today = gym_today(self.gym_a)
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210",
            email="rahul@example.com",
        )
        plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.sub = MemberSubscription.objects.create(
            gym=self.gym_a, member=self.member, plan=plan, plan_name="Monthly",
            price="1500.00", start_date=self.today,
            end_date=self.today + timedelta(days=29),
        )

    def pay(self, amount="500.00", member=None):
        member = member or self.member
        payment = Payment.objects.create(
            gym=member.gym, member=member,
            subscription=self.sub if member == self.member else None,
            amount=amount, method="upi", paid_on=self.today,
        )
        # Reload it so amounts are real numbers, exactly as the app sees them.
        return Payment.objects.get(pk=payment.pk)

    # ---- the helper ----

    def test_sends_to_member_and_records_the_time(self):
        receipt = self.pay().receipt
        self.assertIsNone(receipt.emailed_at)
        self.assertTrue(send_receipt_email(receipt))
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["rahul@example.com"])
        self.assertIn("RC-0001", message.subject)
        self.assertIn("Gym A", message.subject)
        self.assertIn("₹500.00", message.body)
        self.assertIn("Rahul Patil", message.body)
        self.assertIn("Monthly", message.body)
        self.assertIn("₹1,000.00", message.body)  # balance after this payment
        self.assertEqual(message.alternatives[0][1], "text/html")
        receipt.refresh_from_db()
        self.assertIsNotNone(receipt.emailed_at)

    def test_sender_name_is_the_gym(self):
        send_receipt_email(self.pay().receipt)
        self.assertTrue(mail.outbox[0].from_email.startswith("Gym A <"))

    def test_member_without_email_gets_nothing(self):
        self.member.email = ""
        self.member.save()
        receipt = self.pay().receipt
        self.assertFalse(send_receipt_email(receipt))
        self.assertEqual(len(mail.outbox), 0)
        receipt.refresh_from_db()
        self.assertIsNone(receipt.emailed_at)

    def test_void_payment_is_never_emailed(self):
        payment = self.pay()
        Payment.objects.filter(pk=payment.pk).update(is_void=True)
        receipt = payment.receipt
        receipt.refresh_from_db()
        receipt.payment.refresh_from_db()
        self.assertFalse(send_receipt_email(receipt))
        self.assertEqual(len(mail.outbox), 0)

    def test_another_address_can_be_given(self):
        send_receipt_email(self.pay().receipt, to_email="other@example.com")
        self.assertEqual(mail.outbox[0].to, ["other@example.com"])

    def test_names_typed_by_people_are_escaped_in_the_html(self):
        self.gym_a.name = "Fit <script>alert(1)</script> Gym"
        self.gym_a.save()
        send_receipt_email(self.pay().receipt)
        html = mail.outbox[0].alternatives[0][0]
        self.assertNotIn("<script>", html)
        self.assertIn("&lt;script&gt;", html)

    def test_phone_number_is_not_in_the_email(self):
        send_receipt_email(self.pay().receipt)
        message = mail.outbox[0]
        self.assertNotIn("9876543210", message.body)
        self.assertNotIn("9876543210", message.alternatives[0][0])

    @override_settings(FRONTEND_URL="http://localhost:5173")
    def test_no_link_while_running_on_localhost(self):
        send_receipt_email(self.pay().receipt)
        self.assertNotIn("/receipt/", mail.outbox[0].body)

    @override_settings(FRONTEND_URL="https://gym.example.com")
    def test_link_is_included_on_a_public_address(self):
        receipt = self.pay().receipt
        send_receipt_email(receipt)
        expected = f"https://gym.example.com/receipt/{receipt.token}"
        self.assertIn(expected, mail.outbox[0].body)
        self.assertIn(expected, mail.outbox[0].alternatives[0][0])

    # ---- the automatic send when a payment is saved ----

    def test_payment_sends_a_receipt_automatically(self):
        with self.captureOnCommitCallbacks(execute=True):
            payment = self.pay()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["rahul@example.com"])
        payment.receipt.refresh_from_db()
        self.assertIsNotNone(payment.receipt.emailed_at)

    def test_nothing_is_sent_for_a_member_without_email(self):
        self.member.email = ""
        self.member.save()
        with self.captureOnCommitCallbacks(execute=True):
            self.pay()
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(EMAIL_HOST_USER="", EMAIL_HOST_PASSWORD="")
    def test_nothing_is_sent_when_gmail_is_not_configured(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.pay()
        self.assertEqual(len(mail.outbox), 0)

    def test_a_mail_failure_never_stops_the_payment(self):
        with patch(
            "payments.emails.send_receipt_email", side_effect=RuntimeError("smtp down")
        ):
            with self.assertLogs("payments.emails", level="ERROR"):
                with self.captureOnCommitCallbacks(execute=True):
                    payment = self.pay()
        self.assertTrue(Payment.objects.filter(pk=payment.pk).exists())
        self.assertEqual(payment.receipt.code, "RC-0001")
        self.assertEqual(len(mail.outbox), 0)

    # ---- gym isolation ----

    def test_each_receipt_goes_only_to_its_own_gyms_member(self):
        other = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001",
            email="b@example.com",
        )
        with self.captureOnCommitCallbacks(execute=True):
            self.pay("500.00")
            self.pay("700.00", member=other)
        recipients = sorted(m.to[0] for m in mail.outbox)
        self.assertEqual(recipients, ["b@example.com", "rahul@example.com"])
        for message in mail.outbox:
            if message.to == ["rahul@example.com"]:
                self.assertIn("Gym A", message.body)
                self.assertNotIn("Gym B", message.body)
                self.assertNotIn("Bmember", message.body)
            else:
                self.assertIn("Gym B", message.body)
                self.assertNotIn("Gym A", message.body)
                self.assertNotIn("Rahul", message.body)


@override_settings(**SENDER)
class EmailReceiptActionTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210",
            email="rahul@example.com",
        )
        self.payment = Payment.objects.create(
            gym=self.gym_a, member=self.member, amount="500.00", method="upi",
            paid_on=gym_today(self.gym_a),
        )
        self.url = f"/api/payments/{self.payment.id}/email-receipt/"
        self.client = APIClient()
        self.client.force_login(self.owner)

    def test_owner_can_email_the_receipt(self):
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["emailed_to"], "rahul@example.com")
        self.assertIsNotNone(response.json()["emailed_at"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["rahul@example.com"])
        self.payment.receipt.refresh_from_db()
        self.assertIsNotNone(self.payment.receipt.emailed_at)

    def test_receptionist_can_resend(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.post(self.url).status_code, 200)
        self.assertEqual(self.client.post(self.url).status_code, 200)
        self.assertEqual(len(mail.outbox), 2)

    def test_trainer_is_refused(self):
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.post(self.url).status_code, 403)
        self.assertEqual(len(mail.outbox), 0)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().post(self.url).status_code, (401, 403))
        self.assertEqual(len(mail.outbox), 0)

    def test_member_without_email_is_a_clear_400(self):
        self.member.email = ""
        self.member.save()
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.json()["detail"].lower())
        self.assertEqual(len(mail.outbox), 0)

    def test_void_payment_is_a_400(self):
        Payment.objects.filter(pk=self.payment.pk).update(is_void=True)
        self.assertEqual(self.client.post(self.url).status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_other_gym_cannot_email_this_receipt(self):
        self.client.force_login(make_user("owner-b@example.com", self.gym_b, "owner"))
        self.assertEqual(self.client.post(self.url).status_code, 404)
        self.assertEqual(len(mail.outbox), 0)

    def test_mail_failure_is_a_502_and_the_payment_stays(self):
        with patch(
            "payments.views.send_receipt_email", side_effect=RuntimeError("smtp down")
        ):
            with self.assertLogs("payments.views", level="ERROR"):
                response = self.client.post(self.url)
        self.assertEqual(response.status_code, 502)
        self.assertTrue(Payment.objects.filter(pk=self.payment.pk).exists())

    def test_get_is_not_allowed(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)                