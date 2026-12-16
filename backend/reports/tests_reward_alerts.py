from datetime import timedelta
from itertools import count

from django.db.models import F
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from loyalty.models import LoyaltyConfig, PointTransaction, RewardTier
from members.models import Member

from .tests import make_gym, make_user

URL = "/api/reports/alerts/"
_ref = count(1)


class RewardAlertTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.silver = self.tier(self.gym_a, "Silver", 100)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def tier(self, gym, name, cp, pct="10.00", **extra):
        return RewardTier.objects.create(
            gym=gym, name=name, cp_required=cp, discount_percent=pct, **extra
        )

    def member(self, n, gym=None, **extra):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}", **extra
        )

    def earn(self, member, cp, days_ago=0):
        """Add a ledger row the way the services do, then move it back in time."""
        tx = PointTransaction.objects.create(
            gym=member.gym,
            member=member,
            cp_amount=cp,
            source_type="checkin" if cp > 0 else "renewal_redemption",
            reference_id=f"t-{next(_ref)}",
        )
        PointTransaction.objects.filter(pk=tx.pk).update(
            created_at=timezone.now() - timedelta(days=days_ago, minutes=1)
        )
        Member.objects.filter(pk=member.pk).update(cp_balance=F("cp_balance") + cp)
        return tx

    def rows(self, client=None):
        data = (client or self.client).get(URL).json()["results"]
        return [r for r in data if r["kind"] == "reward"]

    def test_crossing_a_coupon_line_today_makes_an_alert(self):
        m = self.member(1)
        self.earn(m, 95)
        self.assertEqual(self.rows(), [])
        self.earn(m, 10)
        rows = self.rows()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["member"], m.id)
        self.assertEqual(rows[0]["full_name"], "M1")
        self.assertEqual(rows[0]["tier_name"], "Silver")
        self.assertEqual(rows[0]["cp_required"], 100)
        self.assertEqual(rows[0]["cp_balance"], 105)
        self.assertTrue(rows[0]["id"].startswith(f"reward-{m.id}-{self.silver.id}-"))

    def test_below_the_line_gives_no_alert(self):
        self.earn(self.member(1), 90)
        self.assertEqual(self.rows(), [])

    def test_already_above_the_line_gives_no_new_alert(self):
        m = self.member(1)
        self.earn(m, 120, days_ago=20)  # long ago, outside the window
        self.earn(m, 10)  # was already above 100 before this
        self.assertEqual(self.rows(), [])

    def test_crossing_three_days_ago_still_shows_but_eight_days_ago_does_not(self):
        recent = self.member(1)
        old = self.member(2)
        self.earn(recent, 100, days_ago=3)
        self.earn(old, 100, days_ago=8)
        self.assertEqual([r["full_name"] for r in self.rows()], ["M1"])

    def test_spending_the_coupon_removes_the_alert(self):
        m = self.member(1)
        self.earn(m, 100)
        self.earn(m, -100)
        self.assertEqual(self.rows(), [])

    def test_the_biggest_coupon_reached_is_named(self):
        self.tier(self.gym_a, "Gold", 300)
        m = self.member(1)
        self.earn(m, 350)
        rows = self.rows()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["tier_name"], "Gold")

    def test_a_later_bigger_coupon_gives_a_second_alert_id(self):
        self.tier(self.gym_a, "Gold", 300)
        m = self.member(1)
        self.earn(m, 100, days_ago=2)
        first = self.rows()[0]["id"]
        self.earn(m, 250)
        second = self.rows()[0]
        self.assertNotEqual(first, second["id"])
        self.assertEqual(second["tier_name"], "Gold")

    def test_inactive_coupons_are_ignored(self):
        RewardTier.objects.filter(pk=self.silver.pk).update(is_active=False)
        self.earn(self.member(1), 200)
        self.assertEqual(self.rows(), [])

    def test_switching_rewards_off_removes_the_alerts(self):
        self.earn(self.member(1), 200)
        LoyaltyConfig.objects.create(gym=self.gym_a, is_enabled=False)
        self.assertEqual(self.rows(), [])

    def test_deactivated_members_are_skipped(self):
        m = self.member(1, is_active=False)
        self.earn(m, 200)
        self.assertEqual(self.rows(), [])

    def test_other_gyms_are_never_listed_and_never_share_coupons(self):
        self.tier(self.gym_b, "B Coupon", 50)
        theirs = self.member(1, gym=self.gym_b)
        self.earn(theirs, 60)
        self.assertEqual(self.rows(), [])  # owner A sees nothing from gym B
        client_b = APIClient()
        client_b.force_login(self.owner_b)
        self.assertEqual([r["tier_name"] for r in self.rows(client_b)], ["B Coupon"])
        # A gym A member with 60 CP does not reach gym A's 100 CP coupon.
        self.earn(self.member(2), 60)
        self.assertEqual(self.rows(), [])

    def test_receptionist_sees_it_and_trainer_cannot(self):
        self.earn(self.member(1), 150)
        desk = APIClient()
        desk.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(len(self.rows(desk)), 1)
        trainer = APIClient()
        trainer.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(trainer.get(URL).status_code, 403)