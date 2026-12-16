from datetime import timedelta

from django.db.models import ProtectedError
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan

from .models import Payment

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/payments/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


class PaymentTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_c = Member.objects.create(
            gym=self.gym_a, full_name="Amit Sharma", phone="9876543211"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="B Plan", duration_days=30, price="999.00"
        )
        self.today = gym_today(self.gym_a)
        self.sub_a = self.make_sub(self.member_a, self.plan_a, self.gym_a)
        self.sub_c = self.make_sub(self.member_c, self.plan_a, self.gym_a)
        self.sub_b = self.make_sub(self.member_b, self.plan_b, self.gym_b)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def make_sub(self, member, plan, gym):
        return MemberSubscription.objects.create(
            gym=gym,
            member=member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            start_date=self.today,
            end_date=self.today + timedelta(days=29),
        )

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def pay(self, **extra):
        data = {"member": self.member_a.id, "amount": "1500.00", "method": "cash"}
        data.update(extra)
        return self.client.post(URL, data, format="json")

    def make_payment(self, member, amount, paid_offset=0, method="cash", gym=None, **kw):
        return Payment.objects.create(
            gym=gym or self.gym_a,
            member=member,
            amount=amount,
            method=method,
            paid_on=self.today + timedelta(days=paid_offset),
            **kw,
        )

    def test_record_cash_payment(self):
        response = self.pay()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["amount"], "1500.00")
        self.assertEqual(body["paid_on"], self.day(0))
        self.assertFalse(body["is_void"])
        payment = Payment.objects.get()
        self.assertEqual(payment.gym, self.gym_a)
        self.assertEqual(payment.received_by, self.owner_a)

    def test_payment_can_link_to_subscription(self):
        response = self.pay(subscription=self.sub_a.id, method="upi", reference="UPI123")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Payment.objects.get().subscription, self.sub_a)

    def test_subscription_must_belong_to_same_member(self):
        response = self.pay(subscription=self.sub_c.id)  # sub_c is Amit's
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Payment.objects.count(), 0)

    def test_cannot_use_other_gyms_member(self):
        response = self.pay(member=self.member_b.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Payment.objects.count(), 0)

    def test_cannot_use_other_gyms_subscription(self):
        response = self.pay(subscription=self.sub_b.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Payment.objects.count(), 0)

    def test_other_gyms_payments_are_invisible(self):
        mine = self.make_payment(self.member_a, "100.00")
        theirs = self.make_payment(self.member_b, "200.00", gym=self.gym_b)
        listed = self.client.get(URL).json()["results"]
        self.assertEqual([p["id"] for p in listed], [mine.id])
        self.assertEqual(self.client.get(f"{URL}{theirs.id}/").status_code, 404)

    def test_cannot_void_other_gyms_payment(self):
        theirs = self.make_payment(self.member_b, "200.00", gym=self.gym_b)
        response = self.client.post(
            f"{URL}{theirs.id}/void/", {"reason": "attack"}, format="json"
        )
        self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_void)

    def test_amount_must_be_positive(self):
        for bad in ("0", "-5", "abc"):
            self.assertEqual(self.pay(amount=bad).status_code, 400, bad)
        self.assertEqual(Payment.objects.count(), 0)

    def test_payment_dates(self):
        future = self.pay(paid_on=self.day(1))
        self.assertEqual(future.status_code, 400)
        past = self.pay(paid_on=self.day(-3))
        self.assertEqual(past.status_code, 201)
        self.assertEqual(past.json()["paid_on"], self.day(-3))

    def test_payments_cannot_be_edited_or_deleted(self):
        payment = self.make_payment(self.member_a, "100.00")
        url = f"{URL}{payment.id}/"
        self.assertEqual(self.client.patch(url, {"amount": "1.00"}, format="json").status_code, 405)
        self.assertEqual(self.client.put(url, {}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(url).status_code, 405)
        payment.refresh_from_db()
        self.assertEqual(str(payment.amount), "100.00")

    def test_server_controls_protected_fields(self):
        response = self.pay(
            is_void=True,
            void_reason="sneaky",
            received_by=self.owner_b.id,
            gym=self.gym_b.id,
        )
        self.assertEqual(response.status_code, 201)
        payment = Payment.objects.get()
        self.assertEqual(payment.gym, self.gym_a)
        self.assertEqual(payment.received_by, self.owner_a)
        self.assertFalse(payment.is_void)
        self.assertEqual(payment.void_reason, "")

    def test_void_rules(self):
        payment = self.make_payment(self.member_a, "100.00")
        url = f"{URL}{payment.id}/void/"

        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.client.post(url, {"reason": "x"}, format="json").status_code, 403)

        self.client.force_login(self.owner_a)
        self.assertEqual(self.client.post(url, {}, format="json").status_code, 400)
        done = self.client.post(url, {"reason": "Entered twice"}, format="json")
        self.assertEqual(done.status_code, 200)

        payment.refresh_from_db()
        self.assertTrue(payment.is_void)
        self.assertEqual(payment.void_reason, "Entered twice")
        self.assertEqual(payment.voided_by, self.owner_a)
        self.assertIsNotNone(payment.voided_at)
        self.assertEqual(self.client.post(url, {"reason": "again"}, format="json").status_code, 400)
        # The row is still there for the audit trail.
        self.assertTrue(Payment.objects.filter(pk=payment.pk).exists())

    def test_filters(self):
        p1 = self.make_payment(self.member_a, "100.00", 0, "cash")
        p2 = self.make_payment(self.member_a, "200.00", -10, "upi")
        p3 = self.make_payment(self.member_c, "300.00", -40, "cash")
        p4 = self.make_payment(self.member_a, "400.00", -1, "cash", is_void=True)

        def ids(**params):
            results = self.client.get(URL, params).json()["results"]
            return {p["id"] for p in results}

        self.assertEqual(ids(member=self.member_a.id), {p1.id, p2.id, p4.id})
        self.assertEqual(ids(method="upi"), {p2.id})
        self.assertEqual(ids(date_from=self.day(-11), date_to=self.day(-1)), {p2.id, p4.id})
        self.assertEqual(ids(is_void="true"), {p4.id})
        self.assertEqual(ids(is_void="false"), {p1.id, p2.id, p3.id})
        self.assertEqual(ids(member=self.member_a.id, is_void="false"), {p1.id, p2.id})

    def test_bad_date_filter_is_rejected(self):
        self.assertEqual(self.client.get(URL, {"date_from": "yesterday"}).status_code, 400)
        self.assertEqual(self.client.get(URL, {"date_to": "2026-02-30"}).status_code, 400)

    def test_member_with_payments_cannot_be_deleted(self):
        self.make_payment(self.member_a, "100.00")
        with self.assertRaises(ProtectedError):
            self.member_a.delete()

    def test_trainer_has_no_access(self):
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))