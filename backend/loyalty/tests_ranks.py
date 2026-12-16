from datetime import date
from itertools import count

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from loyalty.models import PointTransaction, RewardTier
from loyalty.ranks import RANKS, rank_info
from members.models import Member
from memberships.models import MembershipPlan, MemberSubscription
from reports.tests import make_gym, make_user

Source = PointTransaction.SourceType
_ref = count(1)


class RankMathTests(SimpleTestCase):
    def test_below_the_first_line_has_no_rank(self):
        current, upcoming = rank_info(599)
        self.assertIsNone(current)
        self.assertEqual(upcoming["key"], "bronze")
        self.assertEqual(upcoming["cp_needed"], 1)

    def test_each_exact_line_gives_that_rank(self):
        for key, _name, cp in RANKS:
            self.assertEqual(rank_info(cp)[0]["key"], key)

    def test_top_rank_has_no_next(self):
        current, upcoming = rank_info(999999)
        self.assertEqual(current["key"], "grandmaster")
        self.assertIsNone(upcoming)

    def test_lines_only_go_up(self):
        lines = [cp for _key, _name, cp in RANKS]
        self.assertEqual(lines, sorted(set(lines)))


class Base(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("o-a@example.com", self.gym_a, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner)

    def member(self, n, gym=None, **extra):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765433{n:02d}", **extra
        )

    def give(self, member, cp, source=Source.CHECKIN):
        return PointTransaction.objects.create(
            gym=member.gym,
            member=member,
            cp_amount=cp,
            source_type=source,
            reference_id=f"r-{next(_ref)}",
        )

    def get(self, group, client=None):
        return (client or self.client).get(f"/api/loyalty/lists/?group={group}")

    def rows(self, group, client=None):
        resp = self.get(group, client)
        self.assertEqual(resp.status_code, 200)
        return resp.json()["results"]


class ListTests(Base):
    def test_issued_lists_earned_cp_and_spending_does_not_lower_it(self):
        big = self.member(1)
        small = self.member(2)
        self.give(big, 700)
        self.give(big, -500, source="renewal_redemption")
        Member.objects.filter(pk=big.pk).update(cp_balance=200)
        self.give(small, 30)
        rows = self.rows("issued")
        self.assertEqual([r["full_name"] for r in rows], ["M1", "M2"])
        self.assertEqual(rows[0]["earned"], 700)
        self.assertEqual(rows[0]["cp_balance"], 200)
        self.assertEqual(rows[0]["rank"]["key"], "bronze")
        self.assertIsNone(rows[1]["rank"])

    def test_issued_never_lists_another_gym(self):
        self.give(self.member(1, gym=self.gym_b), 900)
        self.assertEqual(self.rows("issued"), [])

    def test_leaderboard_is_sorted_skips_deactivated_and_has_the_ladder(self):
        self.give(self.member(1), 650)
        self.give(self.member(2), 1200)
        self.give(self.member(3, is_active=False), 5000)
        data = self.get("leaderboard").json()
        self.assertEqual([r["full_name"] for r in data["results"]], ["M2", "M1"])
        self.assertEqual(data["results"][0]["rank"]["key"], "silver")
        self.assertEqual(len(data["ladder"]), 7)

    def test_near_uses_the_cheapest_coupon_and_this_gym_only(self):
        RewardTier.objects.create(
            gym=self.gym_a, name="Silver", cp_required=100, discount_percent="10.00"
        )
        self.member(1, cp_balance=85)
        self.member(2, cp_balance=90)
        self.member(3, cp_balance=79)  # not near yet
        self.member(4, cp_balance=100)  # already has the coupon
        self.member(5, gym=self.gym_b, cp_balance=90)
        rows = self.rows("near")
        self.assertEqual([r["full_name"] for r in rows], ["M2", "M1"])
        self.assertEqual([r["cp_needed"] for r in rows], [10, 15])

    def test_near_is_empty_without_coupons(self):
        self.member(1, cp_balance=90)
        self.assertEqual(self.rows("near"), [])

    def test_redeemed_lists_renewals_that_used_a_coupon(self):
        m = self.member(1)
        plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1000.00"
        )
        MemberSubscription.objects.create(
            gym=self.gym_a,
            member=m,
            plan=plan,
            plan_name="Monthly",
            price="900.00",
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 30),
            loyalty_cp_spent=100,
        )
        rows = self.rows("redeemed")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["cp_spent"], 100)
        self.assertEqual(rows[0]["plan_name"], "Monthly")

    def test_unknown_group_is_rejected(self):
        self.assertEqual(self.get("nonsense").status_code, 400)

    def test_receptionist_cannot_open_the_lists(self):
        desk = APIClient()
        desk.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.get("issued", desk).status_code, 403)


class MemberRankTests(Base):
    def url(self, member):
        return f"/api/members/{member.id}/rank/"

    def test_rank_and_progress(self):
        m = self.member(1)
        self.give(m, 650)
        data = self.client.get(self.url(m)).json()
        self.assertEqual(data["rank"]["key"], "bronze")
        self.assertEqual(data["next_rank"]["key"], "silver")
        self.assertEqual(data["next_rank"]["cp_needed"], 350)
        self.assertEqual(data["from_cp"], 600)
        self.assertEqual(data["earned"], 650)

    def test_no_rank_yet(self):
        m = self.member(1)
        self.give(m, 40)
        data = self.client.get(self.url(m)).json()
        self.assertIsNone(data["rank"])
        self.assertEqual(data["next_rank"]["key"], "bronze")
        self.assertEqual(data["from_cp"], 0)

    def test_receptionist_ok_trainer_blocked_other_gym_not_found(self):
        m = self.member(1)
        desk = APIClient()
        desk.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(desk.get(self.url(m)).status_code, 200)
        trainer = APIClient()
        trainer.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(trainer.get(self.url(m)).status_code, 403)
        theirs = self.member(2, gym=self.gym_b)
        self.assertEqual(self.client.get(self.url(theirs)).status_code, 404)