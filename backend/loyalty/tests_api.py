from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from reports.tests import make_gym, make_user

from .models import PointTransaction, RewardTier
from .services import add_points, get_config

Source = PointTransaction.SourceType


class LoyaltyApiBase(TestCase):
    """Two gyms, an owner in each, and a client logged in as Gym A's owner."""

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None, **kwargs):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}", **kwargs
        )

    def plan(self, gym=None, name="Monthly"):
        return MembershipPlan.objects.create(
            gym=gym or self.gym_a, name=name, duration_days=30, price="1500.00"
        )

    def tier(self, gym=None, **kwargs):
        values = dict(name="10% off", cp_required=500, discount_percent="10.00")
        values.update(kwargs)
        return RewardTier.objects.create(gym=gym or self.gym_a, **values)

    def rows(self, response):
        """The list from a response, whether or not it is paginated."""
        data = response.json()
        return data["results"] if isinstance(data, dict) else data

    def assert_roles_refused(self, method, url, body=None):
        """Receptionist, trainer and a logged-out visitor must all be turned away."""
        for role in ("receptionist", "trainer"):
            client = APIClient()
            client.force_login(make_user(f"{role}-{method}@example.com", self.gym_a, role))
            response = getattr(client, method)(url, body, format="json")
            self.assertEqual(response.status_code, 403, role)
        response = getattr(APIClient(), method)(url, body, format="json")
        self.assertIn(response.status_code, (401, 403))


class LoyaltyConfigApiTests(LoyaltyApiBase):
    URL = "/api/loyalty/config/"

    def patch(self, body):
        return self.client.patch(self.URL, body, format="json")

    def test_owner_gets_the_defaults(self):
        body = self.client.get(self.URL).json()
        self.assertTrue(body["is_enabled"])
        self.assertEqual(body["base_cp_per_checkin"], 10)
        self.assertFalse(body["promo_active_now"])
        self.assertEqual(body["checkin_cp_today"], 10)

    def test_owner_can_change_the_base_cp(self):
        response = self.patch({"base_cp_per_checkin": 15})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(get_config(self.gym_a).base_cp_per_checkin, 15)
        self.assertEqual(response.json()["checkin_cp_today"], 15)

    def test_an_active_promo_needs_a_cp_value(self):
        response = self.patch({"promo_is_active": True})
        self.assertEqual(response.status_code, 400)
        self.assertIn("promo_cp_per_checkin", response.json())

    def test_promo_end_date_cannot_be_before_start_date(self):
        response = self.patch(
            {
                "promo_start_date": (self.today + timedelta(days=5)).isoformat(),
                "promo_end_date": self.today.isoformat(),
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("promo_end_date", response.json())

    def test_promo_is_active_now_only_inside_its_dates(self):
        response = self.patch(
            {
                "promo_is_active": True,
                "promo_title": "Diwali Special",
                "promo_cp_per_checkin": 20,
                "promo_start_date": (self.today - timedelta(days=1)).isoformat(),
                "promo_end_date": (self.today + timedelta(days=1)).isoformat(),
            }
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["promo_active_now"])
        self.assertEqual(body["checkin_cp_today"], 20)

    def test_promo_that_has_ended_goes_back_to_the_base_cp(self):
        response = self.patch(
            {
                "promo_is_active": True,
                "promo_cp_per_checkin": 20,
                "promo_start_date": (self.today - timedelta(days=5)).isoformat(),
                "promo_end_date": (self.today - timedelta(days=1)).isoformat(),
            }
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertFalse(body["promo_active_now"])
        self.assertEqual(body["checkin_cp_today"], 10)

    def test_a_gym_id_in_the_body_is_ignored(self):
        response = self.patch({"gym": self.gym_b.id, "base_cp_per_checkin": 12})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(get_config(self.gym_a).base_cp_per_checkin, 12)
        self.assertEqual(get_config(self.gym_b).base_cp_per_checkin, 10)

    def test_bad_numbers_are_refused(self):
        self.assertEqual(self.patch({"base_cp_per_checkin": -1}).status_code, 400)
        self.assertEqual(self.patch({"base_cp_per_checkin": 10001}).status_code, 400)
        self.assertEqual(self.patch({"base_cp_per_checkin": "abc"}).status_code, 400)

    def test_gym_b_never_sees_gym_as_settings(self):
        self.patch({"base_cp_per_checkin": 25})
        self.client.force_login(self.owner_b)
        self.assertEqual(self.client.get(self.URL).json()["base_cp_per_checkin"], 10)

    def test_only_the_owner_can_read_or_change_it(self):
        self.assert_roles_refused("get", self.URL)
        self.assert_roles_refused("patch", self.URL, {"base_cp_per_checkin": 99})
        self.assertEqual(get_config(self.gym_a).base_cp_per_checkin, 10)

    def test_post_is_not_allowed(self):
        self.assertEqual(self.client.post(self.URL, {}, format="json").status_code, 405)


class RewardTierApiTests(LoyaltyApiBase):
    URL = "/api/reward-tiers/"

    def create(self, **kwargs):
        body = {"name": "10% off", "cp_required": 500, "discount_percent": "10"}
        body.update(kwargs)
        return self.client.post(self.URL, body, format="json")

    def test_owner_can_create_a_coupon_rule(self):
        response = self.create(max_discount_amount="500")
        self.assertEqual(response.status_code, 201, response.content)
        tier = RewardTier.objects.get()
        self.assertEqual(tier.gym, self.gym_a)
        self.assertEqual(tier.cp_required, 500)
        self.assertEqual(tier.reward_type, "membership_discount")
        self.assertEqual(response.json()["applicable_plans"], [])
        self.assertTrue(response.json()["is_active"])

    def test_a_rule_can_be_limited_to_some_plans(self):
        plan = self.plan()
        response = self.create(applicable_plans=[plan.id])
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(list(RewardTier.objects.get().applicable_plans.all()), [plan])

    def test_another_gyms_plan_is_refused(self):
        other_plan = self.plan(gym=self.gym_b, name="B plan")
        response = self.create(applicable_plans=[other_plan.id])
        self.assertEqual(response.status_code, 400)
        self.assertIn("applicable_plans", response.json())
        self.assertEqual(RewardTier.objects.count(), 0)

    def test_gym_and_reward_type_in_the_body_are_ignored(self):
        response = self.create(gym=self.gym_b.id, reward_type="store_item")
        self.assertEqual(response.status_code, 201, response.content)
        tier = RewardTier.objects.get()
        self.assertEqual(tier.gym, self.gym_a)
        self.assertEqual(tier.reward_type, "membership_discount")

    def test_bad_numbers_are_refused(self):
        self.assertEqual(self.create(discount_percent="0").status_code, 400)
        self.assertEqual(self.create(discount_percent="101").status_code, 400)
        self.assertEqual(self.create(cp_required=0).status_code, 400)
        self.assertEqual(self.create(max_discount_amount="-5").status_code, 400)
        self.assertEqual(self.create(name="").status_code, 400)
        self.assertEqual(RewardTier.objects.count(), 0)

    def test_list_shows_only_this_gyms_rules(self):
        mine = self.tier(name="Mine")
        self.tier(gym=self.gym_b, name="Theirs")
        rows = self.rows(self.client.get(self.URL))
        self.assertEqual([r["id"] for r in rows], [mine.id])

    def test_owner_can_edit_and_deactivate_a_rule(self):
        tier = self.tier()
        response = self.client.patch(
            f"{self.URL}{tier.id}/",
            {"is_active": False, "cp_required": 600},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        tier.refresh_from_db()
        self.assertFalse(tier.is_active)
        self.assertEqual(tier.cp_required, 600)

    def test_another_gyms_rule_is_a_404(self):
        theirs = self.tier(gym=self.gym_b)
        response = self.client.patch(
            f"{self.URL}{theirs.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertTrue(theirs.is_active)
        self.assertEqual(self.client.get(f"{self.URL}{theirs.id}/").status_code, 404)

    def test_rules_cannot_be_deleted(self):
        tier = self.tier()
        self.assertEqual(self.client.delete(f"{self.URL}{tier.id}/").status_code, 405)
        self.assertEqual(RewardTier.objects.count(), 1)

    def test_only_the_owner_can_use_it(self):
        tier = self.tier()
        self.assert_roles_refused("get", self.URL)
        self.assert_roles_refused(
            "post", self.URL, {"name": "x", "cp_required": 5, "discount_percent": "5"}
        )
        self.assert_roles_refused("patch", f"{self.URL}{tier.id}/", {"is_active": False})
        self.assertEqual(RewardTier.objects.count(), 1)


class LoyaltyStatsApiTests(LoyaltyApiBase):
    URL = "/api/loyalty/stats/"

    def stats(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_a_new_gym_has_all_zeros(self):
        body = self.stats()
        self.assertEqual(body["total_cp_issued"], 0)
        self.assertEqual(body["coupons_redeemed"], 0)
        self.assertEqual(body["members_near_reward"], 0)
        self.assertIsNone(body["lowest_coupon_cp"])

    def test_cp_issued_takes_off_reversals_and_ignores_refunds(self):
        member = self.member(1)
        other = self.member(2, gym=self.gym_b)
        gym = self.gym_a
        add_points(gym=gym, member=member, cp_amount=10, source_type=Source.CHECKIN, reference_id="att-1")
        add_points(gym=gym, member=member, cp_amount=200, source_type=Source.PLAN_BONUS, reference_id="sub-1")
        add_points(gym=gym, member=member, cp_amount=-10, source_type=Source.CHECKIN, reference_id="att-1-reversal")
        add_points(gym=gym, member=member, cp_amount=500, source_type=Source.RENEWAL_REDEMPTION, reference_id="sub-2-refund")
        add_points(gym=self.gym_b, member=other, cp_amount=999, source_type=Source.CHECKIN, reference_id="att-1")
        self.assertEqual(self.stats()["total_cp_issued"], 200)

    def test_members_near_the_cheapest_coupon(self):
        self.tier(cp_required=500)
        self.tier(name="Bigger", cp_required=900, discount_percent="20.00")
        self.member(1, cp_balance=399)  # too far
        self.member(2, cp_balance=400)  # near
        self.member(3, cp_balance=499)  # near
        self.member(4, cp_balance=500)  # already has it
        self.member(5, cp_balance=450, is_active=False)  # deactivated
        self.member(6, gym=self.gym_b, cp_balance=450)  # another gym
        body = self.stats()
        self.assertEqual(body["members_near_reward"], 2)
        self.assertEqual(body["lowest_coupon_cp"], 500)
        self.assertEqual(body["near_reward_from_cp"], 400)

    def test_deactivated_rules_are_ignored(self):
        self.tier(is_active=False)
        self.member(1, cp_balance=450)
        body = self.stats()
        self.assertIsNone(body["lowest_coupon_cp"])
        self.assertEqual(body["members_near_reward"], 0)

    def test_coupons_redeemed_skips_cancelled_and_other_gyms(self):
        plan = self.plan()
        plan_b = self.plan(gym=self.gym_b, name="B plan")
        start = self.today
        end = self.today + timedelta(days=29)

        def sub(member, plan, spent, cancelled=False):
            return MemberSubscription.objects.create(
                gym=member.gym, member=member, plan=plan, plan_name=plan.name,
                price="1350.00", bonus_cp=0, loyalty_discount="150.00",
                loyalty_cp_spent=spent, start_date=start, end_date=end,
                is_cancelled=cancelled,
            )

        sub(self.member(1), plan, 500)                    # counts
        sub(self.member(2), plan, 500, cancelled=True)    # cancelled
        sub(self.member(3), plan, 0)                      # no coupon used
        sub(self.member(4, gym=self.gym_b), plan_b, 500)  # another gym
        self.assertEqual(self.stats()["coupons_redeemed"], 1)

    def test_only_the_owner_can_see_the_stats(self):
        self.assert_roles_refused("get", self.URL)
class MemberCouponsApiTests(LoyaltyApiBase):
    def url(self, member, plan):
        return f"/api/members/{member.id}/coupons/?plan={plan.id}"

    def test_lists_usable_and_locked_coupons_with_the_discount(self):
        plan = self.plan()
        member = self.member(1, cp_balance=600)
        self.tier(cp_required=500, max_discount_amount="100.00")
        self.tier(name="Big", cp_required=900, discount_percent="20.00")
        body = self.client.get(self.url(member, plan)).json()
        self.assertEqual(body["cp_balance"], 600)
        first, second = body["coupons"]
        self.assertTrue(first["usable"])
        self.assertEqual(first["discount"], "100.00")  # 10% of 1500 is 150, capped at 100
        self.assertFalse(second["usable"])
        self.assertEqual(second["cp_needed"], 300)
        self.assertIsNone(second["discount"])

    def test_a_coupon_limited_to_another_plan_is_not_offered(self):
        plan = self.plan()
        other = self.plan(name="Yearly")
        member = self.member(1, cp_balance=600)
        self.tier().applicable_plans.add(other)
        self.assertEqual(self.client.get(self.url(member, plan)).json()["coupons"], [])

    def test_nothing_is_offered_when_cp_rewards_are_off(self):
        plan = self.plan()
        member = self.member(1, cp_balance=600)
        self.tier()
        config = get_config(self.gym_a)
        config.is_enabled = False
        config.save()
        self.assertEqual(self.client.get(self.url(member, plan)).json()["coupons"], [])

    def test_other_gyms_member_or_plan_is_a_404(self):
        plan = self.plan()
        member = self.member(1)
        plan_b = self.plan(gym=self.gym_b, name="B plan")
        member_b = self.member(2, gym=self.gym_b)
        self.assertEqual(self.client.get(self.url(member_b, plan)).status_code, 404)
        self.assertEqual(self.client.get(self.url(member, plan_b)).status_code, 404)
        self.assertEqual(self.client.get(f"/api/members/{member.id}/coupons/").status_code, 400)

    def test_receptionist_allowed_trainer_refused(self):
        plan = self.plan()
        url = self.url(self.member(1), plan)
        rec = APIClient()
        rec.force_login(make_user("rec-coupons@example.com", self.gym_a, "receptionist"))
        self.assertEqual(rec.get(url).status_code, 200)
        trainer = APIClient()
        trainer.force_login(make_user("tr-coupons@example.com", self.gym_a, "trainer"))
        self.assertEqual(trainer.get(url).status_code, 403)
        self.assertIn(APIClient().get(url).status_code, (401, 403))        
