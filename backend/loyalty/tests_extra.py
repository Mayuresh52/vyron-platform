from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from attendance.models import Attendance
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment
from reports.tests import make_gym, make_user

from .models import LoyaltyConfig, PointTransaction, RewardTier
from .services import add_points

Source = PointTransaction.SourceType


class LoyaltyBase(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30,
            price=Decimal("1500.00"), bonus_cp=200,
        )
        self.other_plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Yearly", duration_days=365,
            price=Decimal("12000.00"),
        )
        self.member = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    # ---- helpers ----

    def balance(self, member=None):
        return Member.objects.get(pk=(member or self.member).pk).cp_balance

    def rows(self, source=None, member=None):
        qs = PointTransaction.objects.filter(member=member or self.member)
        if source:
            qs = qs.filter(source_type=source)
        return qs

    def make_sub(self, bonus_cp=0, price=Decimal("1500.00"), member=None):
        return MemberSubscription.objects.create(
            gym=self.gym_a,
            member=member or self.member,
            plan=self.plan,
            plan_name="Monthly",
            price=price,
            start_date=self.today,
            end_date=self.today + timedelta(days=29),
            bonus_cp=bonus_cp,
        )

    def pay(self, sub, amount, member=None):
        return Payment.objects.create(
            gym=self.gym_a,
            member=member or self.member,
            subscription=sub,
            amount=Decimal(amount),
            method="cash",
            paid_on=self.today,
        )

    def give_cp(self, amount, ref="test-1"):
        add_points(
            gym=self.gym_a,
            member=self.member,
            cp_amount=amount,
            source_type=Source.MANUAL_ADJUSTMENT,
            reference_id=ref,
        )

    def checkin(self):
        return self.client.post(
            "/api/attendance/", {"member": self.member.id}, format="json"
        )


class CheckinCPTests(LoyaltyBase):
    def test_check_in_gives_ten_cp(self):
        self.make_sub()
        response = self.checkin()
        self.assertEqual(response.status_code, 201)
        loyalty = response.json()["loyalty"]
        self.assertTrue(loyalty["enabled"])
        self.assertEqual(loyalty["awarded"], 10)
        self.assertEqual(loyalty["cp_balance"], 10)
        self.assertEqual(self.balance(), 10)
        self.assertEqual(self.rows(Source.CHECKIN).count(), 1)

    def test_second_check_in_same_day_gives_nothing_more(self):
        self.make_sub()
        self.assertEqual(self.checkin().status_code, 201)
        self.assertEqual(self.checkin().status_code, 409)
        self.assertEqual(self.balance(), 10)
        self.assertEqual(self.rows(Source.CHECKIN).count(), 1)

    def test_refused_check_in_gives_no_cp(self):
        response = self.checkin()  # no subscription
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.balance(), 0)
        self.assertEqual(self.rows().count(), 0)

    def test_festival_promo_gives_the_boosted_amount(self):
        LoyaltyConfig.objects.create(
            gym=self.gym_a, promo_is_active=True,
            promo_title="Diwali Special", promo_cp_per_checkin=15,
        )
        self.make_sub()
        loyalty = self.checkin().json()["loyalty"]
        self.assertEqual(loyalty["awarded"], 15)
        self.assertEqual(loyalty["promo_title"], "Diwali Special")
        self.assertEqual(self.balance(), 15)

    def test_expired_promo_gives_the_normal_amount(self):
        LoyaltyConfig.objects.create(
            gym=self.gym_a, promo_is_active=True,
            promo_title="Old promo", promo_cp_per_checkin=15,
            promo_start_date=self.today - timedelta(days=10),
            promo_end_date=self.today - timedelta(days=3),
        )
        self.make_sub()
        self.assertEqual(self.checkin().json()["loyalty"]["awarded"], 10)

    def test_switched_off_gives_no_cp(self):
        LoyaltyConfig.objects.create(gym=self.gym_a, is_enabled=False)
        self.make_sub()
        response = self.checkin()
        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.json()["loyalty"]["enabled"])
        self.assertEqual(self.balance(), 0)

    def test_progress_towards_the_next_coupon(self):
        RewardTier.objects.create(
            gym=self.gym_a, name="10% off", cp_required=50,
            discount_percent=Decimal("10"),
        )
        self.make_sub()
        loyalty = self.checkin().json()["loyalty"]
        self.assertIsNone(loyalty["ready_tier"])
        self.assertEqual(loyalty["next_tier"]["cp_needed"], 40)
        self.assertEqual(loyalty["next_tier"]["visits_needed"], 4)

    def test_owner_removing_a_check_in_takes_the_cp_back(self):
        self.make_sub()
        record_id = self.checkin().json()["id"]
        self.assertEqual(self.balance(), 10)
        self.assertEqual(
            self.client.delete(f"/api/attendance/{record_id}/").status_code, 204
        )
        self.assertEqual(self.balance(), 0)
        self.assertFalse(Attendance.objects.filter(pk=record_id).exists())
        # The ledger keeps both rows: +10 and the -10 reversal.
        self.assertEqual(self.rows(Source.CHECKIN).count(), 2)

    def test_cp_stays_inside_the_gym(self):
        self.make_sub()
        self.checkin()
        self.assertEqual(PointTransaction.objects.filter(gym=self.gym_b).count(), 0)
        self.assertEqual(self.balance(self.member_b), 0)


class PlanBonusTests(LoyaltyBase):
    def test_bonus_only_when_fully_paid(self):
        sub = self.make_sub(bonus_cp=200)
        self.pay(sub, "500.00")
        self.assertEqual(self.balance(), 0)
        self.pay(sub, "1000.00")
        self.assertEqual(self.balance(), 200)
        self.assertEqual(self.rows(Source.PLAN_BONUS).count(), 1)

    def test_bonus_is_never_paid_twice(self):
        sub = self.make_sub(bonus_cp=200)
        self.pay(sub, "1500.00")
        self.pay(sub, "100.00")  # extra payment after the dues are cleared
        self.assertEqual(self.balance(), 200)
        self.assertEqual(self.rows(Source.PLAN_BONUS).count(), 1)

    def test_plan_without_bonus_gives_nothing(self):
        sub = self.make_sub(bonus_cp=0)
        self.pay(sub, "1500.00")
        self.assertEqual(self.balance(), 0)

    def test_payment_not_linked_to_a_plan_gives_nothing(self):
        self.pay(None, "1500.00")
        self.assertEqual(self.balance(), 0)

    def test_switched_off_gives_no_bonus(self):
        LoyaltyConfig.objects.create(gym=self.gym_a, is_enabled=False)
        sub = self.make_sub(bonus_cp=200)
        self.pay(sub, "1500.00")
        self.assertEqual(self.balance(), 0)

    def test_voiding_the_payment_takes_the_bonus_back_for_good(self):
        sub = self.make_sub(bonus_cp=200)
        self.pay(sub, "500.00")
        second = self.pay(sub, "1000.00")
        self.assertEqual(self.balance(), 200)

        response = self.client.post(
            f"/api/payments/{second.id}/void/", {"reason": "Mistake"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.balance(), 0)

        # Paying again never gives the bonus a second time.
        self.pay(sub, "1000.00")
        self.assertEqual(self.balance(), 0)

    def test_cancelling_the_subscription_takes_the_bonus_back(self):
        sub = self.make_sub(bonus_cp=200)
        self.pay(sub, "1500.00")
        self.assertEqual(self.balance(), 200)
        response = self.client.post(f"/api/subscriptions/{sub.id}/cancel/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.balance(), 0)


class PaymentToastTests(LoyaltyBase):
    """The payment response carries what the 'Full payment cleared' message needs."""

    def post_payment(self, sub, amount):
        return self.client.post(
            "/api/payments/",
            {
                "member": self.member.id,
                "subscription": sub.id if sub else None,
                "amount": amount,
                "method": "cash",
            },
            format="json",
        )

    def test_only_the_payment_that_clears_the_dues_reports_a_bonus(self):
        sub = self.make_sub(bonus_cp=200)
        first = self.post_payment(sub, "500.00")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()["loyalty"]["bonus_credited"], 0)

        second = self.post_payment(sub, "1000.00")
        self.assertEqual(second.status_code, 201)
        self.assertEqual(second.json()["loyalty"]["bonus_credited"], 200)
        self.assertEqual(second.json()["loyalty"]["cp_balance"], 200)

        extra = self.post_payment(sub, "10.00")
        # The API refuses extra payments on a fully paid plan.
        self.assertEqual(extra.status_code, 400)
        self.assertEqual(self.balance(), 200)

    def test_payment_without_a_plan_reports_zero(self):
        response = self.post_payment(None, "300.00")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["loyalty"]["bonus_credited"], 0)


class CouponTests(LoyaltyBase):
    def setUp(self):
        super().setUp()
        self.tier = RewardTier.objects.create(
            gym=self.gym_a, name="10% off", cp_required=100,
            discount_percent=Decimal("10"),
        )

    def renew(self, **extra):
        body = {"plan": self.plan.id}
        body.update(extra)
        return self.client.post(
            f"/api/members/{self.member.id}/renew/", body, format="json"
        )

    def test_coupon_lowers_the_price_and_spends_the_cp(self):
        self.give_cp(100)
        response = self.renew(reward_tier=self.tier.id)
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(Decimal(str(body["subscription"]["price"])), Decimal("1350.00"))
        self.assertEqual(body["loyalty"]["cp_spent"], 100)
        self.assertEqual(Decimal(str(body["loyalty"]["discount"])), Decimal("150.00"))
        self.assertEqual(self.balance(), 0)
        self.assertEqual(self.rows(Source.RENEWAL_REDEMPTION).count(), 1)

    def test_max_discount_amount_caps_the_discount(self):
        self.tier.max_discount_amount = Decimal("100.00")
        self.tier.save()
        self.give_cp(100)
        body = self.renew(reward_tier=self.tier.id).json()
        self.assertEqual(Decimal(str(body["subscription"]["price"])), Decimal("1400.00"))

    def test_not_enough_cp_is_refused_and_nothing_changes(self):
        self.give_cp(99)
        response = self.renew(reward_tier=self.tier.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 0)
        self.assertEqual(self.balance(), 99)

    def test_coupon_for_other_plans_is_refused(self):
        self.tier.applicable_plans.add(self.other_plan)
        self.give_cp(100)
        response = self.renew(reward_tier=self.tier.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.balance(), 100)

    def test_inactive_coupon_is_refused(self):
        self.tier.is_active = False
        self.tier.save()
        self.give_cp(100)
        self.assertEqual(self.renew(reward_tier=self.tier.id).status_code, 400)

    def test_other_gyms_coupon_is_refused(self):
        theirs = RewardTier.objects.create(
            gym=self.gym_b, name="B coupon", cp_required=10,
            discount_percent=Decimal("50"),
        )
        self.give_cp(100)
        self.assertEqual(self.renew(reward_tier=theirs.id).status_code, 400)
        self.assertEqual(self.balance(), 100)

    def test_cancelling_the_renewal_refunds_the_coupon_cp(self):
        self.give_cp(100)
        sub_id = self.renew(reward_tier=self.tier.id).json()["subscription"]["id"]
        self.assertEqual(self.balance(), 0)
        self.assertEqual(
            self.client.post(f"/api/subscriptions/{sub_id}/cancel/").status_code, 200
        )
        self.assertEqual(self.balance(), 100)

    def test_renew_with_full_payment_credits_the_plan_bonus(self):
        response = self.renew(payment={"amount": "1500.00", "method": "cash"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["loyalty"]["bonus_credited"], 200)
        self.assertEqual(self.balance(), 200)

    def test_renew_with_partial_payment_gives_no_bonus_yet(self):
        response = self.renew(payment={"amount": "500.00", "method": "cash"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["loyalty"]["bonus_credited"], 0)
        self.assertEqual(self.balance(), 0)


class LedgerTests(LoyaltyBase):
    def test_same_reference_never_pays_twice(self):
        for _ in range(2):
            add_points(
                gym=self.gym_a, member=self.member, cp_amount=50,
                source_type=Source.MANUAL_ADJUSTMENT, reference_id="same-ref",
            )
        self.assertEqual(self.balance(), 50)
        self.assertEqual(self.rows().count(), 1)

    def test_database_enforces_one_row_per_reference(self):
        PointTransaction.objects.create(
            gym=self.gym_a, member=self.member, cp_amount=5,
            source_type=Source.CHECKIN, reference_id="att-1",
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                PointTransaction.objects.create(
                    gym=self.gym_a, member=self.member, cp_amount=5,
                    source_type=Source.CHECKIN, reference_id="att-1",
                )

    def test_ledger_rows_cannot_be_edited_or_deleted(self):
        row = PointTransaction.objects.create(
            gym=self.gym_a, member=self.member, cp_amount=5,
            source_type=Source.CHECKIN, reference_id="att-2",
        )
        row.cp_amount = 999
        with self.assertRaises(ValueError):
            row.save()
        with self.assertRaises(ValueError):
            row.delete()

    def test_balance_matches_the_ledger(self):
        self.give_cp(100, "a")
        self.give_cp(-30, "b")
        total = sum(self.rows().values_list("cp_amount", flat=True))
        self.assertEqual(self.balance(), total)
        self.assertEqual(total, 70)