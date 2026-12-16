from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from attendance.models import Attendance
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .models import LoyaltyConfig, PointTransaction, RewardTier
from .services import add_points, get_config

Source = PointTransaction.SourceType
PASSWORD = "Str0ng!Pass#2026"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name, timezone="Asia/Kolkata"):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym, timezone=timezone)
    return gym


class LoyaltyBase(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.monthly = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.quarterly = MembershipPlan.objects.create(
            gym=self.gym_a,
            name="Quarterly",
            duration_days=90,
            price="4000.00",
            bonus_cp=200,
        )
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    # ----- small helpers -----

    def balance(self, member):
        member_id = member.id if hasattr(member, "id") else member
        return Member.objects.get(pk=member_id).cp_balance

    def seed_cp(self, member, amount, ref="seed"):
        return add_points(
            gym=member.gym,
            member=member,
            cp_amount=amount,
            source_type=Source.MANUAL_ADJUSTMENT,
            reference_id=ref,
            note="test",
        )

    def make_tier(self, gym=None, **kwargs):
        values = {
            "name": "10% off",
            "cp_required": 100,
            "discount_percent": Decimal("10"),
        }
        values.update(kwargs)
        return RewardTier.objects.create(gym=gym or self.gym_a, **values)

    def give_plan(self, member, plan=None):
        plan = plan or self.monthly
        return MemberSubscription.objects.create(
            gym=member.gym,
            member=member,
            plan=plan,
            plan_name=plan.name,
            price=plan.price,
            bonus_cp=plan.bonus_cp,
            start_date=self.today,
            end_date=self.today + timedelta(days=plan.duration_days - 1),
        )

    def checkin(self, member, override=False, plan=True):
        # The expiry rule refuses members without a plan, so give one first.
        if plan and not MemberSubscription.objects.filter(member=member).exists():
            self.give_plan(member)
        return self.client.post(
            "/api/attendance/", {"member": member.id, "override": override}, format="json"
        )

    def register(self, plan, pay=None, phone="9111111111"):
        data = {"member": {"full_name": "New Person", "phone": phone}, "plan": plan.id}
        if pay is not None:
            data["payment"] = {"amount": pay, "method": "cash"}
        response = self.client.post("/api/members/register/", data, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def pay(self, member_id, subscription_id, amount):
        response = self.client.post(
            "/api/payments/",
            {
                "member": member_id,
                "subscription": subscription_id,
                "amount": amount,
                "method": "cash",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def renew(self, member, plan, **extra):
        return self.client.post(
            f"/api/members/{member.id}/renew/", {"plan": plan.id, **extra}, format="json"
        )

    def ledger(self, **filters):
        return PointTransaction.objects.filter(**filters).order_by("id")


class ConfigTests(LoyaltyBase):
    def test_get_config_creates_one_row_with_defaults(self):
        config = get_config(self.gym_a)
        again = get_config(self.gym_a)
        self.assertEqual(config.pk, again.pk)
        self.assertEqual(LoyaltyConfig.objects.filter(gym=self.gym_a).count(), 1)
        self.assertTrue(config.is_enabled)
        self.assertEqual(config.base_cp_per_checkin, 10)

    def test_base_cp_when_no_promo(self):
        config = get_config(self.gym_a)
        self.assertEqual(config.effective_checkin_cp(self.today), (10, None))

    def test_promo_inside_dates(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_title = "Diwali Special"
        config.promo_cp_per_checkin = 15
        config.promo_start_date = self.today - timedelta(days=1)
        config.promo_end_date = self.today + timedelta(days=1)
        config.save()
        self.assertEqual(config.effective_checkin_cp(self.today), (15, "Diwali Special"))
        # The first and last day count (dates are inclusive).
        self.assertEqual(
            config.effective_checkin_cp(config.promo_start_date), (15, "Diwali Special")
        )
        self.assertEqual(
            config.effective_checkin_cp(config.promo_end_date), (15, "Diwali Special")
        )

    def test_promo_outside_dates_falls_back_to_base(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_title = "Old offer"
        config.promo_cp_per_checkin = 15
        config.promo_start_date = self.today - timedelta(days=10)
        config.promo_end_date = self.today - timedelta(days=1)
        config.save()
        self.assertEqual(config.effective_checkin_cp(self.today), (10, None))
        config.promo_start_date = self.today + timedelta(days=1)
        config.promo_end_date = self.today + timedelta(days=5)
        self.assertEqual(config.effective_checkin_cp(self.today), (10, None))

    def test_promo_without_dates_stays_on_until_switched_off(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_title = ""
        config.promo_cp_per_checkin = 20
        self.assertEqual(config.effective_checkin_cp(self.today), (20, "Special offer"))
        config.promo_is_active = False
        self.assertEqual(config.effective_checkin_cp(self.today), (10, None))

    def test_promo_with_no_cp_value_is_ignored(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_cp_per_checkin = None
        self.assertEqual(config.effective_checkin_cp(self.today), (10, None))

    def test_database_rejects_promo_end_before_start(self):
        config = get_config(self.gym_a)
        config.promo_start_date = self.today
        config.promo_end_date = self.today - timedelta(days=1)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                config.save()

    def test_one_config_per_gym_in_the_database(self):
        get_config(self.gym_a)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                LoyaltyConfig.objects.create(gym=self.gym_a)


class LedgerTests(LoyaltyBase):
    def test_add_points_updates_ledger_and_balance_together(self):
        row = self.seed_cp(self.member_a, 30)
        self.assertEqual(row.cp_amount, 30)
        self.assertEqual(self.balance(self.member_a), 30)
        self.assertEqual(self.member_a.cp_balance, 30)  # caller's copy is updated too

    def test_same_reference_is_never_paid_twice(self):
        self.assertIsNotNone(self.seed_cp(self.member_a, 30, ref="x"))
        self.assertIsNone(self.seed_cp(self.member_a, 30, ref="x"))
        self.assertEqual(self.balance(self.member_a), 30)
        self.assertEqual(self.ledger(gym=self.gym_a).count(), 1)

    def test_database_blocks_duplicate_reference(self):
        PointTransaction.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            cp_amount=5,
            source_type=Source.CHECKIN,
            reference_id="dup",
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                PointTransaction.objects.create(
                    gym=self.gym_a,
                    member=self.member_a,
                    cp_amount=5,
                    source_type=Source.CHECKIN,
                    reference_id="dup",
                )

    def test_ledger_rows_cannot_be_edited_or_deleted(self):
        row = self.seed_cp(self.member_a, 30)
        row.cp_amount = 999
        with self.assertRaises(ValueError):
            row.save()
        with self.assertRaises(ValueError):
            row.delete()
        self.assertEqual(PointTransaction.objects.get(pk=row.pk).cp_amount, 30)

    def test_zero_points_write_nothing(self):
        self.assertIsNone(self.seed_cp(self.member_a, 0))
        self.assertEqual(self.ledger(gym=self.gym_a).count(), 0)

    def test_cannot_give_points_to_another_gyms_member(self):
        with self.assertRaises(Member.DoesNotExist):
            add_points(
                gym=self.gym_a,
                member=self.member_b,
                cp_amount=10,
                source_type=Source.MANUAL_ADJUSTMENT,
                reference_id="cross",
            )
        self.assertEqual(self.balance(self.member_b), 0)

    def test_cp_balance_cannot_be_set_through_the_api(self):
        response = self.client.patch(
            f"/api/members/{self.member_a.id}/", {"cp_balance": 9999}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.balance(self.member_a), 0)

    def test_members_api_shows_cp_balance(self):
        self.seed_cp(self.member_a, 42)
        body = self.client.get(f"/api/members/{self.member_a.id}/").json()
        self.assertEqual(body["cp_balance"], 42)


class CheckInCpTests(LoyaltyBase):
    def test_check_in_awards_base_cp(self):
        self.give_plan(self.member_a)
        response = self.checkin(self.member_a, override=False)
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertTrue(body["loyalty"]["enabled"])
        self.assertEqual(body["loyalty"]["awarded"], 10)
        self.assertEqual(body["loyalty"]["cp_balance"], 10)
        self.assertIsNone(body["loyalty"]["promo_title"])
        self.assertEqual(self.balance(self.member_a), 10)
        row = self.ledger(gym=self.gym_a).get()
        self.assertEqual(row.cp_amount, 10)
        self.assertEqual(row.source_type, Source.CHECKIN)
        self.assertEqual(row.reference_id, f"att-{body['id']}")

    def test_festival_boost_awards_promo_cp_and_names_it(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_title = "Diwali Special"
        config.promo_cp_per_checkin = 15
        config.promo_start_date = self.today
        config.promo_end_date = self.today + timedelta(days=3)
        config.save()
        body = self.checkin(self.member_a).json()
        self.assertEqual(body["loyalty"]["awarded"], 15)
        self.assertEqual(body["loyalty"]["promo_title"], "Diwali Special")
        self.assertEqual(self.balance(self.member_a), 15)

    def test_expired_festival_boost_gives_base_cp(self):
        config = get_config(self.gym_a)
        config.promo_is_active = True
        config.promo_title = "Old"
        config.promo_cp_per_checkin = 15
        config.promo_start_date = self.today - timedelta(days=9)
        config.promo_end_date = self.today - timedelta(days=1)
        config.save()
        body = self.checkin(self.member_a).json()
        self.assertEqual(body["loyalty"]["awarded"], 10)
        self.assertIsNone(body["loyalty"]["promo_title"])

    def test_second_check_in_same_day_gives_no_extra_cp(self):
        self.give_plan(self.member_a)
        self.assertEqual(self.checkin(self.member_a, override=False).status_code, 201)
        again = self.checkin(self.member_a, override=False)
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "already_checked_in")
        self.assertEqual(self.balance(self.member_a), 10)
        self.assertEqual(self.ledger(gym=self.gym_a).count(), 1)

    def test_override_check_in_still_earns_cp(self):
        # An override only works for a plan that ended within the grace days.
        self.gym_a.grace_days = 10
        self.gym_a.save()
        lapsed = self.give_plan(self.member_a)
        MemberSubscription.objects.filter(pk=lapsed.pk).update(
            start_date=self.today - timedelta(days=32),
            end_date=self.today - timedelta(days=2),
        )
        response = self.checkin(self.member_a, override=True)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["was_override"])
        self.assertEqual(self.balance(self.member_a), 10)

    def test_refused_check_in_gives_no_cp(self):
        response = self.checkin(self.member_a, override=False, plan=False)  # no plan
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.balance(self.member_a), 0)
        self.assertEqual(self.ledger(gym=self.gym_a).count(), 0)

    def test_loyalty_switched_off_gives_nothing_but_check_in_works(self):
        config = get_config(self.gym_a)
        config.is_enabled = False
        config.save()
        response = self.checkin(self.member_a)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["loyalty"], {"enabled": False})
        self.assertEqual(self.balance(self.member_a), 0)
        self.assertEqual(self.ledger(gym=self.gym_a).count(), 0)

    def test_progress_towards_next_coupon(self):
        tier = self.make_tier(cp_required=50)
        loyalty = self.checkin(self.member_a).json()["loyalty"]
        self.assertIsNone(loyalty["ready_tier"])
        self.assertEqual(loyalty["next_tier"]["id"], tier.id)
        self.assertEqual(loyalty["next_tier"]["cp_needed"], 40)
        self.assertEqual(loyalty["next_tier"]["visits_needed"], 4)
        self.assertEqual(loyalty["next_tier"]["discount_percent"], 10.0)

    def test_reward_ready_when_enough_cp(self):
        tier = self.make_tier(cp_required=500)
        self.seed_cp(self.member_a, 495)
        loyalty = self.checkin(self.member_a).json()["loyalty"]
        self.assertEqual(loyalty["cp_balance"], 505)
        self.assertEqual(loyalty["ready_tier"]["id"], tier.id)
        self.assertIsNone(loyalty["next_tier"])

    def test_other_gyms_and_inactive_coupons_are_not_offered(self):
        self.make_tier(gym=self.gym_b, cp_required=1)
        self.make_tier(cp_required=1, is_active=False)
        loyalty = self.checkin(self.member_a).json()["loyalty"]
        self.assertIsNone(loyalty["ready_tier"])
        self.assertIsNone(loyalty["next_tier"])

    def test_removing_a_check_in_takes_its_cp_back(self):
        body = self.checkin(self.member_a).json()
        self.assertEqual(self.balance(self.member_a), 10)
        response = self.client.delete(f"/api/attendance/{body['id']}/")
        self.assertEqual(response.status_code, 204)
        self.assertEqual(self.balance(self.member_a), 0)
        rows = list(self.ledger(gym=self.gym_a))
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1].cp_amount, -10)
        self.assertEqual(rows[1].reference_id, f"att-{body['id']}-reversal")
        self.assertFalse(Attendance.objects.filter(pk=body["id"]).exists())

    def test_receptionist_cannot_remove_a_check_in_and_cp_stays(self):
        body = self.checkin(self.member_a).json()
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        self.assertEqual(self.client.delete(f"/api/attendance/{body['id']}/").status_code, 403)
        self.assertEqual(self.balance(self.member_a), 10)

    def test_check_in_cp_stays_inside_the_gym(self):
        self.checkin(self.member_a)
        self.assertEqual(self.ledger(gym=self.gym_b).count(), 0)
        self.assertEqual(self.balance(self.member_b), 0)
        # The other gym's owner cannot remove this gym's check-in (and so cannot touch its CP).
        attendance = Attendance.objects.get()
        self.client.force_login(self.owner_b)
        self.assertEqual(self.client.delete(f"/api/attendance/{attendance.id}/").status_code, 404)
        self.assertEqual(self.balance(self.member_a), 10)


class PlanBonusTests(LoyaltyBase):
    def test_plan_bonus_is_copied_to_the_subscription(self):
        body = self.register(self.quarterly, pay="4000.00")
        self.assertEqual(body["subscription"]["bonus_cp"], 200)

    def test_full_payment_at_registration_credits_the_bonus(self):
        body = self.register(self.quarterly, pay="4000.00")
        member_id = body["member"]["id"]
        self.assertEqual(self.balance(member_id), 200)
        row = self.ledger(gym=self.gym_a, source_type=Source.PLAN_BONUS).get()
        self.assertEqual(row.cp_amount, 200)
        self.assertEqual(row.reference_id, f"sub-{body['subscription']['id']}")

    def test_partial_payment_gives_no_bonus_until_dues_are_cleared(self):
        body = self.register(self.quarterly, pay="1000.00")
        member_id, sub_id = body["member"]["id"], body["subscription"]["id"]
        self.assertEqual(self.balance(member_id), 0)
        self.pay(member_id, sub_id, "2000.00")  # 3000 of 4000
        self.assertEqual(self.balance(member_id), 0)
        self.pay(member_id, sub_id, "1000.00")  # the final payment
        self.assertEqual(self.balance(member_id), 200)

    def test_no_payment_means_no_bonus(self):
        body = self.register(self.quarterly)
        self.assertEqual(self.balance(body["member"]["id"]), 0)

    def test_bonus_is_given_only_once_even_with_extra_payments(self):
        body = self.register(self.quarterly, pay="4000.00")
        member_id, sub_id = body["member"]["id"], body["subscription"]["id"]
        # The API now refuses extra payments on a plan that is already fully paid.
        extra = self.client.post(
            "/api/payments/",
            {"member": member_id, "subscription": sub_id, "amount": "100.00", "method": "cash"},
            format="json",
        )
        self.assertEqual(extra.status_code, 400)
        self.assertEqual(self.balance(member_id), 200)
        self.assertEqual(self.ledger(gym=self.gym_a, source_type=Source.PLAN_BONUS).count(), 1)

    def test_plan_without_bonus_gives_nothing(self):
        body = self.register(self.monthly, pay="1500.00")
        self.assertEqual(self.balance(body["member"]["id"]), 0)
        self.assertEqual(self.ledger(gym=self.gym_a, source_type=Source.PLAN_BONUS).count(), 0)

    def test_renewal_paid_in_full_credits_the_bonus(self):
        response = self.renew(
            self.member_a, self.quarterly, payment={"amount": "4000.00", "method": "upi"}
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["loyalty"]["bonus_credited"], 200)
        self.assertEqual(response.json()["loyalty"]["cp_balance"], 200)
        self.assertEqual(self.balance(self.member_a), 200)

    def test_renewal_paid_partly_then_cleared_later(self):
        response = self.renew(
            self.member_a, self.quarterly, payment={"amount": "500.00", "method": "cash"}
        )
        self.assertEqual(response.json()["loyalty"]["bonus_credited"], 0)
        self.assertEqual(self.balance(self.member_a), 0)
        sub_id = response.json()["subscription"]["id"]
        self.pay(self.member_a.id, sub_id, "3500.00")
        self.assertEqual(self.balance(self.member_a), 200)

    def test_voiding_the_payment_takes_the_bonus_back_and_it_is_not_given_again(self):
        body = self.register(self.quarterly, pay="4000.00")
        member_id, sub_id = body["member"]["id"], body["subscription"]["id"]
        payment_id = body["payment"]["id"]
        self.assertEqual(self.balance(member_id), 200)

        response = self.client.post(
            f"/api/payments/{payment_id}/void/", {"reason": "wrong amount"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.balance(member_id), 0)
        reversal = self.ledger(gym=self.gym_a, reference_id=f"sub-{sub_id}-reversal").get()
        self.assertEqual(reversal.cp_amount, -200)

        # Paying in full again does not give the bonus a second time.
        self.pay(member_id, sub_id, "4000.00")
        self.assertEqual(self.balance(member_id), 0)

    def test_voiding_a_payment_that_never_earned_a_bonus_changes_nothing(self):
        body = self.register(self.quarterly, pay="1000.00")
        self.client.post(
            f"/api/payments/{body['payment']['id']}/void/", {"reason": "oops"}, format="json"
        )
        self.assertEqual(self.balance(body["member"]["id"]), 0)
        self.assertEqual(self.ledger(gym=self.gym_a, source_type=Source.PLAN_BONUS).count(), 0)

    def test_cancelling_the_subscription_takes_the_bonus_back(self):
        body = self.register(self.quarterly, pay="4000.00")
        member_id, sub_id = body["member"]["id"], body["subscription"]["id"]
        response = self.client.post(f"/api/subscriptions/{sub_id}/cancel/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.balance(member_id), 0)
        self.assertTrue(self.ledger(gym=self.gym_a, reference_id=f"sub-{sub_id}-reversal").exists())

    def test_later_plan_edit_does_not_change_the_bonus_already_promised(self):
        body = self.register(self.quarterly, pay="1000.00")
        member_id, sub_id = body["member"]["id"], body["subscription"]["id"]
        patched = self.client.patch(
            f"/api/plans/{self.quarterly.id}/", {"bonus_cp": 999}, format="json"
        )
        self.assertEqual(patched.status_code, 200)
        self.assertEqual(patched.json()["bonus_cp"], 999)
        self.pay(member_id, sub_id, "3000.00")
        self.assertEqual(self.balance(member_id), 200)

    def test_subscriptions_created_without_a_bonus_never_earn_one(self):
        # Bulk imports create subscriptions directly, with the default bonus of 0.
        sub = MemberSubscription.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            plan=self.quarterly,
            plan_name="Quarterly",
            price="4000.00",
            start_date=self.today,
            end_date=self.today + timedelta(days=89),
        )
        Payment.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            subscription=sub,
            amount="4000.00",
            method="cash",
            paid_on=self.today,
        )
        self.assertEqual(self.balance(self.member_a), 0)

    def test_payment_not_linked_to_a_plan_gives_nothing(self):
        Payment.objects.create(
            gym=self.gym_a,
            member=self.member_a,
            amount="4000.00",
            method="cash",
            paid_on=self.today,
        )
        self.assertEqual(self.balance(self.member_a), 0)

    def test_no_bonus_while_loyalty_is_switched_off(self):
        config = get_config(self.gym_a)
        config.is_enabled = False
        config.save()
        body = self.register(self.quarterly, pay="4000.00")
        self.assertEqual(self.balance(body["member"]["id"]), 0)


class CouponTests(LoyaltyBase):
    def test_coupon_lowers_the_price_and_spends_the_cp(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 201, response.content)
        sub = MemberSubscription.objects.get(pk=response.json()["subscription"]["id"])
        self.assertEqual(sub.price, Decimal("1350.00"))
        self.assertEqual(sub.loyalty_discount, Decimal("150.00"))
        self.assertEqual(sub.loyalty_cp_spent, 100)
        self.assertEqual(self.balance(self.member_a), 0)
        row = self.ledger(gym=self.gym_a, source_type=Source.RENEWAL_REDEMPTION).get()
        self.assertEqual(row.cp_amount, -100)
        self.assertEqual(row.reference_id, f"sub-{sub.id}")
        loyalty = response.json()["loyalty"]
        self.assertEqual(Decimal(str(loyalty["discount"])), Decimal("150.00"))
        self.assertEqual(loyalty["cp_spent"], 100)
        self.assertEqual(loyalty["cp_balance"], 0)

    def test_max_discount_cap_is_respected(self):
        tier = self.make_tier(max_discount_amount=Decimal("100.00"))
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        sub = MemberSubscription.objects.get(pk=response.json()["subscription"]["id"])
        self.assertEqual(sub.loyalty_discount, Decimal("100.00"))
        self.assertEqual(sub.price, Decimal("1400.00"))

    def test_without_a_coupon_nothing_changes(self):
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly)
        sub = MemberSubscription.objects.get(pk=response.json()["subscription"]["id"])
        self.assertEqual(sub.price, Decimal("1500.00"))
        self.assertEqual(sub.loyalty_discount, Decimal("0.00"))
        self.assertEqual(sub.loyalty_cp_spent, 0)
        self.assertEqual(self.balance(self.member_a), 100)

    def test_not_enough_cp_is_refused_and_nothing_is_created(self):
        tier = self.make_tier(cp_required=100)
        self.seed_cp(self.member_a, 99)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 400)
        self.assertIn("reward_tier", response.json())
        self.assertEqual(MemberSubscription.objects.count(), 0)
        self.assertEqual(self.balance(self.member_a), 99)

    def test_coupon_for_other_plans_is_refused(self):
        tier = self.make_tier()
        tier.applicable_plans.add(self.quarterly)
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.balance(self.member_a), 100)
        # The plan it is meant for works.
        ok = self.renew(self.member_a, self.quarterly, reward_tier=tier.id)
        self.assertEqual(ok.status_code, 201, ok.content)
        sub = MemberSubscription.objects.get(pk=ok.json()["subscription"]["id"])
        self.assertEqual(sub.price, Decimal("3600.00"))

    def test_inactive_coupon_is_refused(self):
        tier = self.make_tier(is_active=False)
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 0)

    def test_another_gyms_coupon_is_refused(self):
        tier_b = self.make_tier(gym=self.gym_b)
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier_b.id)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 0)
        self.assertEqual(self.balance(self.member_a), 100)

    def test_garbage_coupon_id_is_refused(self):
        response = self.renew(self.member_a, self.monthly, reward_tier="abc")
        self.assertEqual(response.status_code, 400)
        self.assertIn("reward_tier", response.json())

    def test_coupon_refused_when_loyalty_is_switched_off(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        config = get_config(self.gym_a)
        config.is_enabled = False
        config.save()
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 400)

    def test_same_cp_cannot_be_spent_twice(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        first = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(first.status_code, 201)
        second = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(second.status_code, 400)
        self.assertEqual(MemberSubscription.objects.count(), 1)
        self.assertEqual(self.balance(self.member_a), 0)

    def test_dues_and_payment_use_the_discounted_price(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        response = self.renew(
            self.member_a,
            self.monthly,
            reward_tier=tier.id,
            payment={"amount": "1000.00", "method": "cash"},
        )
        self.assertEqual(response.status_code, 201, response.content)
        member = self.client.get(f"/api/members/{self.member_a.id}/").json()
        self.assertEqual(Decimal(str(member["pending_due"])), Decimal("350.00"))
        sub_id = response.json()["subscription"]["id"]
        self.pay(self.member_a.id, sub_id, "350.00")
        member = self.client.get(f"/api/members/{self.member_a.id}/").json()
        self.assertEqual(Decimal(str(member["pending_due"])), Decimal("0.00"))

    def test_cancelling_a_coupon_subscription_refunds_the_cp_once(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        sub_id = response.json()["subscription"]["id"]
        self.assertEqual(self.balance(self.member_a), 0)

        cancel = self.client.post(f"/api/subscriptions/{sub_id}/cancel/")
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(self.balance(self.member_a), 100)
        refund = self.ledger(gym=self.gym_a, reference_id=f"sub-{sub_id}-refund").get()
        self.assertEqual(refund.cp_amount, 100)

        again = self.client.post(f"/api/subscriptions/{sub_id}/cancel/")
        self.assertEqual(again.status_code, 400)
        self.assertEqual(self.balance(self.member_a), 100)

    def test_receptionist_can_use_a_coupon(self):
        tier = self.make_tier()
        self.seed_cp(self.member_a, 100)
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        self.client.force_login(receptionist)
        response = self.renew(self.member_a, self.monthly, reward_tier=tier.id)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(self.balance(self.member_a), 0)

    def test_other_gym_cannot_renew_this_gyms_member_or_spend_its_cp(self):
        tier_b = self.make_tier(gym=self.gym_b)
        plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="Basic", duration_days=30, price="1000.00"
        )
        self.seed_cp(self.member_a, 100)
        self.client.force_login(self.owner_b)
        response = self.renew(self.member_a, plan_b, reward_tier=tier_b.id)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.balance(self.member_a), 100)


class PlanApiTests(LoyaltyBase):
    def test_bonus_cp_defaults_to_zero_and_can_be_set(self):
        created = self.client.post(
            "/api/plans/",
            {"name": "Yearly", "duration_days": 365, "price": "9000.00"},
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.json()["bonus_cp"], 0)
        patched = self.client.patch(
            f"/api/plans/{created.json()['id']}/", {"bonus_cp": 500}, format="json"
        )
        self.assertEqual(patched.json()["bonus_cp"], 500)

    def test_negative_bonus_is_rejected(self):
        response = self.client.patch(
            f"/api/plans/{self.quarterly.id}/", {"bonus_cp": -5}, format="json"
        )
        self.assertEqual(response.status_code, 400)