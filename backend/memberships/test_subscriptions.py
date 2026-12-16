from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member

from .models import MemberSubscription, MembershipPlan

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/subscriptions/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name, timezone="Asia/Kolkata"):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym, timezone=timezone)
    return gym


class SubscriptionTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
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
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def subscribe(self, **extra):
        data = {"member": self.member_a.id, "plan": self.plan_a.id}
        data.update(extra)
        return self.client.post(URL, data, format="json")

    def make_sub(self, start_offset, days, gym=None, member=None, plan=None, **kwargs):
        """Create a subscription directly, bypassing the API rules."""
        start = self.today + timedelta(days=start_offset)
        return MemberSubscription.objects.create(
            gym=gym or self.gym_a,
            member=member or self.member_a,
            plan=plan or self.plan_a,
            plan_name="Monthly",
            price="1500.00",
            start_date=start,
            end_date=start + timedelta(days=days - 1),
            **kwargs,
        )

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def test_create_computes_dates_and_snapshots_price(self):
        response = self.subscribe()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["start_date"], self.day(0))
        self.assertEqual(body["end_date"], self.day(29))  # inclusive, 30 days
        self.assertEqual(body["plan_name"], "Monthly")
        self.assertEqual(body["price"], "1500.00")
        self.assertEqual(body["status"], "active")

    def test_renewal_starts_day_after_current_ends(self):
        self.subscribe()
        second = self.subscribe().json()
        self.assertEqual(second["start_date"], self.day(30))
        self.assertEqual(second["status"], "upcoming")

    def test_new_subscription_after_expiry_starts_today(self):
        self.make_sub(-60, 30)  # ended 31 days ago
        response = self.subscribe()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["start_date"], self.day(0))

    def test_overlapping_dates_rejected(self):
        self.subscribe()
        response = self.subscribe(start_date=self.day(5))
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 1)

    def test_price_snapshot_survives_plan_change(self):
        self.subscribe()
        self.plan_a.price = "1800.00"
        self.plan_a.save()
        subscription = MemberSubscription.objects.get()
        self.assertEqual(subscription.price, Decimal("1500.00"))

    def test_cannot_use_other_gyms_plan(self):
        response = self.subscribe(plan=self.plan_b.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 0)

    def test_cannot_use_other_gyms_member(self):
        response = self.subscribe(member=self.member_b.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 0)

    def test_other_gyms_subscriptions_are_invisible(self):
        mine = self.make_sub(0, 30)
        theirs = self.make_sub(
            0, 30, gym=self.gym_b, member=self.member_b, plan=self.plan_b
        )
        listed = self.client.get(URL).json()["results"]
        self.assertEqual([s["id"] for s in listed], [mine.id])
        self.assertEqual(self.client.get(f"{URL}{theirs.id}/").status_code, 404)

    def test_cannot_cancel_other_gyms_subscription(self):
        theirs = self.make_sub(
            0, 30, gym=self.gym_b, member=self.member_b, plan=self.plan_b
        )
        response = self.client.post(f"{URL}{theirs.id}/cancel/")
        self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_cancelled)

    def test_only_owner_can_cancel(self):
        subscription = self.make_sub(0, 30)
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.client.post(f"{URL}{subscription.id}/cancel/").status_code, 403)

        self.client.force_login(self.owner_a)
        done = self.client.post(f"{URL}{subscription.id}/cancel/")
        self.assertEqual(done.status_code, 200)
        self.assertEqual(done.json()["status"], "cancelled")
        again = self.client.post(f"{URL}{subscription.id}/cancel/")
        self.assertEqual(again.status_code, 400)

    def test_inactive_member_or_plan_rejected(self):
        self.member_a.is_active = False
        self.member_a.save()
        self.assertEqual(self.subscribe().status_code, 400)

        self.member_a.is_active = True
        self.member_a.save()
        self.plan_a.is_active = False
        self.plan_a.save()
        self.assertEqual(self.subscribe().status_code, 400)

    def test_status_filter(self):
        active = self.make_sub(-5, 30)
        expired = self.make_sub(-100, 30)
        upcoming = self.make_sub(50, 30)
        cancelled = self.make_sub(-200, 30, is_cancelled=True)

        def ids(status):
            response = self.client.get(URL, {"status": status})
            return {s["id"] for s in response.json()["results"]}

        self.assertEqual(ids("active"), {active.id})
        self.assertEqual(ids("expired"), {expired.id})
        self.assertEqual(ids("upcoming"), {upcoming.id})
        self.assertEqual(ids("cancelled"), {cancelled.id})

    def test_no_edit_or_delete(self):
        subscription = self.make_sub(0, 30)
        url = f"{URL}{subscription.id}/"
        self.assertEqual(self.client.patch(url, {"price": "1"}, format="json").status_code, 405)
        self.assertEqual(self.client.put(url, {}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(url).status_code, 405)

    def test_server_controls_computed_fields(self):
        response = self.subscribe(
            end_date="2099-01-01",
            price="1.00",
            plan_name="Hacked",
            is_cancelled=True,
            gym=self.gym_b.id,
        )
        self.assertEqual(response.status_code, 201)
        subscription = MemberSubscription.objects.get()
        self.assertEqual(subscription.gym, self.gym_a)
        self.assertEqual(subscription.price, Decimal("1500.00"))
        self.assertEqual(subscription.plan_name, "Monthly")
        self.assertFalse(subscription.is_cancelled)
        self.assertEqual(subscription.end_date.isoformat(), self.day(29))

    def test_trainer_has_no_access(self):
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        self.client.force_login(trainer)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_gym_today_uses_the_gyms_own_timezone(self):
        east = make_gym("East", "Pacific/Kiritimati")  # UTC+14
        west = make_gym("West", "Etc/GMT+12")  # UTC-12
        # 26 hours apart, so their calendar dates can never match.
        self.assertNotEqual(gym_today(east), gym_today(west))
        # A gym with no settings row falls back to the default timezone.
        self.assertIsNotNone(gym_today(Gym.objects.create(name="No Settings")))