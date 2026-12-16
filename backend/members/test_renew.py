from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .models import Member

PASSWORD = "Str0ng!Pass#2026"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


class RenewMemberTests(TestCase):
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
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        # Rahul has a plan that is running now and ends 19 days from today.
        self.existing = MemberSubscription.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            plan=self.plan_a,
            plan_name="Monthly",
            price="1500.00",
            start_date=self.today - timedelta(days=10),
            end_date=self.today + timedelta(days=19),
        )
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def renew(self, member=None, **body):
        member = member or self.member_a
        body.setdefault("plan", self.plan_a.id)
        return self.client.post(f"/api/members/{member.id}/renew/", body, format="json")

    def assert_nothing_new(self):
        self.assertEqual(MemberSubscription.objects.count(), 1)  # only the existing one
        self.assertEqual(Payment.objects.count(), 0)

    def test_renewal_starts_after_current_plan_and_records_payment(self):
        response = self.renew(payment={"amount": "1500.00", "method": "upi", "reference": "R1"})
        self.assertEqual(response.status_code, 201)
        body = response.json()
        sub = body["subscription"]
        self.assertEqual(sub["start_date"], self.day(20))
        self.assertEqual(sub["end_date"], self.day(49))
        self.assertEqual(sub["status"], "upcoming")
        self.assertEqual(body["payment"]["subscription"], sub["id"])
        self.assertEqual(body["payment"]["member"], self.member_a.id)
        self.assertEqual(MemberSubscription.objects.count(), 2)
        payment = Payment.objects.get()
        self.assertEqual(payment.received_by, self.owner_a)
        self.assertEqual(payment.gym, self.gym_a)

    def test_renewal_without_payment(self):
        response = self.renew()
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.json()["payment"])
        self.assertEqual(MemberSubscription.objects.count(), 2)
        self.assertEqual(Payment.objects.count(), 0)

    def test_member_with_expired_plan_renews_from_today(self):
        MemberSubscription.objects.filter(pk=self.existing.pk).update(
            start_date=self.today - timedelta(days=40),
            end_date=self.today - timedelta(days=11),
        )
        response = self.renew()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["subscription"]["start_date"], self.day(0))

    def test_invalid_payment_rolls_back_the_new_subscription(self):
        # The subscription is created first, then the payment fails. Both must vanish.
        response = self.renew(payment={"amount": "0", "method": "cash"})
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_new()

    def test_overlapping_start_date_is_rejected(self):
        response = self.renew(start_date=self.day(0))  # inside the running plan
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_new()

    def test_cannot_renew_other_gyms_member(self):
        response = self.renew(member=self.member_b)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(MemberSubscription.objects.filter(member=self.member_b).count(), 0)

    def test_cannot_use_other_gyms_plan(self):
        response = self.renew(plan=self.plan_b.id)
        self.assertEqual(response.status_code, 400)
        self.assert_nothing_new()

    def test_deactivated_member_cannot_renew(self):
        self.member_a.is_active = False
        self.member_a.save()
        self.assertEqual(self.renew().status_code, 400)
        self.assert_nothing_new()

    def test_payment_cannot_be_redirected_elsewhere(self):
        response = self.renew(
            payment={
                "amount": "100.00",
                "method": "cash",
                "member": self.member_b.id,
                "subscription": self.existing.id,
                "gym": self.gym_b.id,
            }
        )
        self.assertEqual(response.status_code, 201)
        payment = Payment.objects.get()
        new_subscription = MemberSubscription.objects.exclude(pk=self.existing.pk).get()
        self.assertEqual(payment.member, self.member_a)
        self.assertEqual(payment.subscription, new_subscription)
        self.assertEqual(payment.gym, self.gym_a)

    def test_malformed_payloads_are_rejected(self):
        url = f"/api/members/{self.member_a.id}/renew/"
        bad_payment = self.client.post(
            url, {"plan": self.plan_a.id, "payment": "abc"}, format="json"
        )
        self.assertEqual(bad_payment.status_code, 400)
        not_an_object = self.client.post(url, [], format="json")
        self.assertEqual(not_an_object.status_code, 400)
        self.assert_nothing_new()

    def test_roles(self):
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        self.assertEqual(self.renew().status_code, 403)

        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.renew().status_code, 201)

        anonymous = APIClient().post(f"/api/members/{self.member_a.id}/renew/", {}, format="json")
        self.assertIn(anonymous.status_code, (401, 403))