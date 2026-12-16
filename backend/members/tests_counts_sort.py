from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment
from reports.tests import make_gym, make_user


class MemberCountsAndSortTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.today = gym_today(self.gym)
        self.client = APIClient()
        self.client.force_login(make_user("o@example.com", self.gym, "owner"))
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1500.00"
        )

    def make(self, name, phone, ends_in=None, paid="1500.00", active=True):
        m = Member.objects.create(gym=self.gym, full_name=name, phone=phone, is_active=active)
        if ends_in is not None:
            end = self.today + timedelta(days=ends_in)
            sub = MemberSubscription.objects.create(
                gym=self.gym,
                member=m,
                plan=self.plan,
                plan_name="Monthly",
                price="1500.00",
                start_date=end - timedelta(days=29),
                end_date=end,
            )
            if paid:
                Payment.objects.create(
                    gym=self.gym,
                    member=m,
                    subscription=sub,
                    amount=paid,
                    method="cash",
                    paid_on=self.today,
                )
        return m

    def seed(self):
        self.make("A", "9000000001", ends_in=20, paid="1500.00")
        self.make("B", "9000000002", ends_in=3, paid="500.00")    # owes 1000
        self.make("C", "9000000003", ends_in=-5, paid="1000.00")  # owes 500
        self.make("D", "9000000004")
        self.make("E", "9000000005", active=False)

    def names(self, sort):
        rows = self.client.get(f"/api/members/?is_active=true&sort={sort}").json()["results"]
        return [r["full_name"] for r in rows]

    def test_counts_for_the_filter_pills(self):
        self.seed()
        counts = self.client.get("/api/members/counts/").json()
        self.assertEqual(
            counts,
            {
                "all": 4,
                "birthday": 0,
                "active": 2,
                "expiring": 1,
                "expired": 1,
                "upcoming": 0,
                "no_plan": 1,
                "deactivated": 1,
                "dues": 2,
            },
        )

    def test_sort_by_expiry_puts_members_without_a_plan_last(self):
        self.seed()
        self.assertEqual(self.names("expires"), ["C", "B", "A", "D"])
        self.assertEqual(self.names("-expires"), ["A", "B", "C", "D"])

    def test_sort_by_dues(self):
        self.seed()
        self.assertEqual(self.names("-dues"), ["B", "C", "A", "D"])
        self.assertEqual(self.names("dues"), ["A", "D", "C", "B"])

    def test_trainer_gets_no_dues_count_and_no_money_sort(self):
        self.seed()
        self.client.force_login(make_user("t@example.com", self.gym, "trainer"))
        self.assertNotIn("dues", self.client.get("/api/members/counts/").json())
        self.assertEqual(self.client.get("/api/members/?sort=-dues").status_code, 200)