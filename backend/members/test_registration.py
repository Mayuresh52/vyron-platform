from datetime import timedelta
from unittest.mock import patch

from django.db import IntegrityError
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .models import Member

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/members/register/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


class RegisterMemberTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan_a = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="B Plan", duration_days=30, price="999.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def register(self, **extra):
        data = {
            "member": {"full_name": "Rahul Patil", "phone": "98765 43210"},
            "plan": self.plan_a.id,
            "payment": {"amount": "1500.00", "method": "upi", "reference": "UPI123"},
        }
        data.update(extra)
        return self.client.post(URL, data, format="json")

    def assert_nothing_created(self):
        self.assertEqual(Member.objects.count(), 0)
        self.assertEqual(MemberSubscription.objects.count(), 0)
        self.assertEqual(Payment.objects.count(), 0)

    def test_registers_member_subscription_and_payment_together(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.json())
        body = response.json()

        self.assertEqual(body["member"]["phone"], "9876543210")
        sub = body["subscription"]
        self.assertEqual(sub["start_date"], self.day(0))
        self.assertEqual(sub["end_date"], self.day(29))
        self.assertEqual(sub["plan_name"], "Monthly")
        self.assertEqual(sub["price"], "1500.00")
        self.assertEqual(sub["status"], "active")
        pay = body["payment"]
        self.assertEqual(pay["amount"], "1500.00")
        self.assertEqual(pay["method"], "upi")
        self.assertEqual(pay["paid_on"], self.day(0))
        self.assertEqual(pay["subscription"], sub["id"])
        self.assertEqual(pay["member"], body["member"]["id"])

        member = Member.objects.get()
        self.assertEqual(member.gym, self.gym_a)
        self.assertEqual(member.created_by, self.owner_a)
        self.assertEqual(MemberSubscription.objects.get().created_by, self.owner_a)
        self.assertEqual(Payment.objects.get().received_by, self.owner_a)

    def test_payment_is_optional(self):
        response = self.register(payment=None)
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.json()["payment"])
        self.assertEqual(Member.objects.count(), 1)
        self.assertEqual(MemberSubscription.objects.count(), 1)
        self.assertEqual(Payment.objects.count(), 0)

    def test_partial_payment_is_allowed(self):
        response = self.register(payment={"amount": "500.00", "method": "cash"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(str(MemberSubscription.objects.get().price), "1500.00")
        self.assertEqual(str(Payment.objects.get().amount), "500.00")

    def test_future_start_date_gives_upcoming_subscription(self):
        response = self.register(start_date=self.day(7))
        self.assertEqual(response.status_code, 201)
        sub = response.json()["subscription"]
        self.assertEqual(sub["start_date"], self.day(7))
        self.assertEqual(sub["end_date"], self.day(36))
        self.assertEqual(sub["status"], "upcoming")

    def test_duplicate_phone_creates_nothing_new(self):
        Member.objects.create(gym=self.gym_a, full_name="Existing", phone="9876543210")
        response = self.register()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Member.objects.count(), 1)
        self.assertEqual(MemberSubscription.objects.count(), 0)
        self.assertEqual(Payment.objects.count(), 0)

    def test_invalid_payment_creates_nothing(self):
        response = self.register(payment={"amount": "0", "method": "cash"})
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_created()

    def test_future_payment_date_rejected(self):
        response = self.register(
            payment={"amount": "100.00", "method": "cash", "paid_on": self.day(1)}
        )
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_created()

    def test_cannot_use_other_gyms_plan(self):
        response = self.register(plan=self.plan_b.id)
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_created()

    def test_inactive_plan_rejected(self):
        self.plan_a.is_active = False
        self.plan_a.save()
        self.assertEqual(self.register().status_code, 400)
        self.assert_nothing_created()

    def test_server_controls_protected_fields(self):
        response = self.register(
            gym=self.gym_b.id,
            member={
                "full_name": "Rahul Patil",
                "phone": "9876543210",
                "gym": self.gym_b.id,
                "created_by": self.owner_b.id,
                "is_active": False,
            },
            payment={
                "amount": "1500.00",
                "method": "cash",
                "gym": self.gym_b.id,
                "received_by": self.owner_b.id,
                "is_void": True,
            },
        )
        self.assertEqual(response.status_code, 201)
        member = Member.objects.get()
        self.assertEqual(member.gym, self.gym_a)
        self.assertEqual(member.created_by, self.owner_a)
        self.assertTrue(member.is_active)
        payment = Payment.objects.get()
        self.assertEqual(payment.gym, self.gym_a)
        self.assertEqual(payment.received_by, self.owner_a)
        self.assertFalse(payment.is_void)

    def test_failure_midway_rolls_everything_back(self):
        # Make the LAST step blow up, after the member and subscription exist.
        with patch.object(Payment.objects, "create", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.register()
        self.assert_nothing_created()

    def test_database_duplicate_race_gives_clean_400(self):
        with patch.object(Member.objects, "create", side_effect=IntegrityError("dup")):
            response = self.register()
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_created()

    def test_receptionist_allowed_and_trainer_blocked(self):
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.register().status_code, 201)

        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        blocked = self.register(member={"full_name": "T", "phone": "9111111111"})
        self.assertEqual(blocked.status_code, 403)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().post(URL, {}, format="json").status_code, (401, 403))

    def test_two_gyms_can_register_the_same_phone(self):
        Member.objects.create(gym=self.gym_a, full_name="Existing", phone="9876543210")
        self.client.force_login(self.owner_b)
        # Gym B's plan costs 999, and a payment can never be more than the price.
        response = self.register(
            plan=self.plan_b.id,
            payment={"amount": "999.00", "method": "upi"},
        )
        self.assertEqual(response.status_code, 201, response.json())
        self.assertEqual(Member.objects.filter(phone="9876543210").count(), 2)