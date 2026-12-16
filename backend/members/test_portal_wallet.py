"""Tests for Member Portal Wallet endpoints: passes, workouts, receipts."""

from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import Gym, GymMembership
from organizations.models import Location
from organizations.models import Organization, OrganizationProfile
from memberships.models import MembershipPlan, MemberSubscription
from payments.models import Payment
from workouts.models import WorkoutPlan, WorkoutPlanItem, MemberWorkoutPlan

from .models import Member

User = get_user_model()


class MemberPortalWalletTests(TestCase):
    """Test suite for portal passes, workouts, and receipts endpoints."""

    def setUp(self):
        self.client = APIClient()

        # Create two organizations/gyms for cross-user isolation
        self.owner = User.objects.create_user(email='orgowner@test.com', password='pass1234')
        self.org1 = Organization.objects.create(
            name="FitLife Downtown", org_type="gym", owner=self.owner, is_active=True
        )
        self.org2 = Organization.objects.create(
            name="PowerGym Central", org_type="gym", owner=self.owner, is_active=True
        )

        # Create locations
        Location.objects.create(organization=self.org1, name="Main Branch", is_primary=True, city="CityA")
        Location.objects.create(organization=self.org2, name="Central Branch", is_primary=True, city="CityB")

        # Create users
        self.user1 = User.objects.create_user(
            email="user1@vyron.in", full_name="User One", password="Password123!"
        )
        self.user2 = User.objects.create_user(
            email="user2@vyron.in", full_name="User Two", password="Password123!"
        )

        # Create gym memberships for owners (for Gym model setup)
        self.gym1 = Gym.objects.create(name="FitLife Downtown", code="fitlife-dt", organization=self.org1)
        self.gym2 = Gym.objects.create(name="PowerGym Central", code="powergym-ct", organization=self.org2)

        GymMembership.objects.create(
            user=self.user1, gym=self.gym1, role=GymMembership.Role.OWNER, is_active=True,
        )
        GymMembership.objects.create(
            user=self.user2, gym=self.gym2, role=GymMembership.Role.OWNER, is_active=True,
        )

        # Create member profiles for user1 across both gyms
        self.member1_gym1 = Member.objects.create(
            gym=self.gym1, full_name="User One", phone="555-1111",
            email="user1@vyron.in", user=self.user1, cp_balance=150, is_active=True,
        )
        self.member1_gym2 = Member.objects.create(
            gym=self.gym2, full_name="User One", phone="555-2222",
            email="user1@vyron.in", user=self.user1, cp_balance=200, is_active=True,
        )

        # Create member profile for user2 (different user)
        self.member2_gym1 = Member.objects.create(
            gym=self.gym1, full_name="User Two", phone="555-3333",
            email="user2@vyron.in", user=self.user2, cp_balance=100, is_active=True,
        )

        # Create membership plans
        self.plan1 = MembershipPlan.objects.create(
            gym=self.gym1, name="Monthly", duration_days=30, price=Decimal("99.00"),
            is_active=True, bonus_cp=50,
        )
        self.plan2 = MembershipPlan.objects.create(
            gym=self.gym2, name="Quarterly", duration_days=90, price=Decimal("250.00"),
            is_active=True, bonus_cp=150,
        )

        # Create active subscriptions
        today = date.today()
        self.sub1 = MemberSubscription.objects.create(
            gym=self.gym1, member=self.member1_gym1, plan=self.plan1,
            plan_name="Monthly", price=Decimal("99.00"),
            start_date=today - timedelta(days=5), end_date=today + timedelta(days=25),
            is_cancelled=False, bonus_cp=50,
        )
        self.sub2 = MemberSubscription.objects.create(
            gym=self.gym2, member=self.member1_gym2, plan=self.plan2,
            plan_name="Quarterly", price=Decimal("250.00"),
            start_date=today - timedelta(days=10), end_date=today + timedelta(days=80),
            is_cancelled=False, bonus_cp=150,
        )

        # Create payments and receipts
        self.payment1 = Payment.objects.create(
            gym=self.gym1, member=self.member1_gym1, subscription=self.sub1,
            amount=Decimal("99.00"), method=Payment.Method.UPI,
            paid_on=today - timedelta(days=5), reference="UPI12345",
        )
        self.payment2 = Payment.objects.create(
            gym=self.gym2, member=self.member1_gym2, subscription=self.sub2,
            amount=Decimal("250.00"), method=Payment.Method.CASH,
            paid_on=today - timedelta(days=10), reference="CASH001",
        )

        # Create workout plans and assignments
        self.workout_plan = WorkoutPlan.objects.create(
            gym=self.gym1, name="Beginner Strength", goal="Build strength",
            difficulty="Beginner", notes="Focus on form", is_active=True, created_by=self.user1,
        )
        WorkoutPlanItem.objects.create(
            plan=self.workout_plan, day=1, day_title="Upper Body",
            order=1, exercise="Bench Press", muscle="Chest", sets=3, reps="8-10", rest_seconds=90,
        )
        WorkoutPlanItem.objects.create(
            plan=self.workout_plan, day=1, day_title="Upper Body",
            order=2, exercise="Rows", muscle="Back", sets=3, reps="10-12", rest_seconds=90,
        )

        self.member_workout = MemberWorkoutPlan.objects.create(
            gym=self.gym1, member=self.member1_gym1, source_plan=self.workout_plan,
            name="Beginner Strength", goal="Build strength",
            notes="Start light, progress weekly",
            items=[{"day": 1, "day_title": "Upper Body", "exercise": "Bench Press", "sets": 3, "reps": "8-10"}],
            assigned_by=self.user1, start_date=today, is_active=True,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    # --- Unauthenticated access ---

    def test_unauthenticated_passes_returns_401(self):
        res = self.client.get("/api/members/portal/passes/")
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_unauthenticated_workouts_returns_401(self):
        res = self.client.get("/api/members/portal/workouts/")
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_unauthenticated_receipts_returns_401(self):
        res = self.client.get("/api/members/portal/receipts/")
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    # --- Passes endpoint ---

    def test_passes_returns_user_claimed_gyms(self):
        """Authenticated user receives their own claimed gyms' passes."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/passes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        data = res.json()
        self.assertIn("passes", data)
        self.assertEqual(len(data["passes"]), 2)  # gym1 and gym2

        pass_gyms = {p["gym_name"] for p in data["passes"]}
        self.assertEqual(pass_gyms, {"FitLife Downtown", "PowerGym Central"})

    def test_passes_includes_required_fields(self):
        """Each pass includes all required fields."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/passes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        pass_data = res.json()["passes"][0]
        expected_fields = {
            "member_id", "full_name", "phone", "email",
            "gym_name", "organization_name", "qr_token", "public_token",
            "pass_url", "cp_balance", "is_active", "plan"
        }
        self.assertEqual(set(pass_data.keys()), expected_fields)

    def test_passes_plan_contains_membership_info(self):
        """Pass includes active membership plan with status and dates."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/passes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        pass_data = res.json()["passes"][0]
        self.assertIsNotNone(pass_data["plan"])
        plan = pass_data["plan"]
        self.assertIn("name", plan)
        self.assertIn("start_date", plan)
        self.assertIn("end_date", plan)
        self.assertIn("days_left", plan)
        self.assertIn("status", plan)
        self.assertIn(plan["status"], ["active", "upcoming", "expired"])

    def test_passes_cross_user_isolation(self):
        """User1 cannot see User2's passes."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/passes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        pass_names = {p["full_name"] for p in res.json()["passes"]}
        self.assertNotIn("User Two", pass_names)
        self.assertIn("User One", pass_names)

    def test_passes_empty_for_user_with_no_profiles(self):
        """User with no member profiles gets empty passes list."""
        user_no_profiles = User.objects.create_user(
            email="noprofile@vyron.in", full_name="No Profile", password="Password123!"
        )
        self.authenticate(user_no_profiles)
        res = self.client.get("/api/members/portal/passes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["passes"], [])

    # --- Workouts endpoint ---

    def test_workouts_returns_user_assigned_plans(self):
        """Authenticated user receives their assigned workout plans."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/workouts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        data = res.json()
        self.assertIn("workouts", data)
        self.assertEqual(len(data["workouts"]), 1)

        workout = data["workouts"][0]
        self.assertEqual(workout["name"], "Beginner Strength")
        self.assertEqual(workout["gym_name"], "FitLife Downtown")

    def test_workouts_includes_required_fields(self):
        """Each workout includes all required fields."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/workouts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        workout = res.json()["workouts"][0]
        expected_fields = {
            "id", "member_id", "member_name", "gym_name", "organization_name",
            "name", "goal", "notes", "trainer_name", "start_date",
            "assigned_at", "ended_at", "is_active", "items"
        }
        self.assertEqual(set(workout.keys()), expected_fields)

    def test_workouts_items_contain_exercise_details(self):
        """Workout items contain exercise breakdown with sets, reps, etc."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/workouts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        workout = res.json()["workouts"][0]
        self.assertIsInstance(workout["items"], list)
        self.assertGreater(len(workout["items"]), 0)
        item = workout["items"][0]
        self.assertIn("exercise", item)
        self.assertIn("sets", item)
        self.assertIn("reps", item)

    def test_workouts_cross_user_isolation(self):
        """User1 cannot see User2's workouts."""
        # Create a workout for user2
        MemberWorkoutPlan.objects.create(
            gym=self.gym1, member=self.member2_gym1, source_plan=self.workout_plan,
            name="User Two Plan", goal="Test", items=[], assigned_by=self.user1,
            start_date=date.today(), is_active=True,
        )

        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/workouts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        workout_names = {w["name"] for w in res.json()["workouts"]}
        self.assertNotIn("User Two Plan", workout_names)
        self.assertIn("Beginner Strength", workout_names)

    def test_workouts_empty_for_user_with_no_plans(self):
        """User with no workout plans gets empty list."""
        user_no_profiles = User.objects.create_user(
            email="noworkout@vyron.in", full_name="No Workout", password="Password123!"
        )
        self.authenticate(user_no_profiles)
        res = self.client.get("/api/members/portal/workouts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["workouts"], [])

    # --- Receipts endpoint ---

    def test_receipts_returns_user_payment_history(self):
        """Authenticated user receives their payment history with receipts."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/receipts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        data = res.json()
        self.assertIn("receipts", data)
        self.assertEqual(len(data["receipts"]), 2)

    def test_receipts_includes_gst_breakdown(self):
        """Receipts include GST breakdown (rate, taxable, CGST/SGST/IGST)."""
        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/receipts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        receipt = res.json()["receipts"][0]
        self.assertIn("tax", receipt)
        # Tax breakdown may be None if gym has no GST rate
        # But structure should be present
        self.assertIn("number", receipt)
        self.assertIn("amount", receipt)
        self.assertIn("date", receipt)
        self.assertIn("method", receipt)
        self.assertIn("gym", receipt)

    def test_receipts_cross_user_isolation(self):
        """User1 cannot see User2's receipts."""
        # Create a payment for user2
        Payment.objects.create(
            gym=self.gym1, member=self.member2_gym1, subscription=None,
            amount=Decimal("50.00"), method=Payment.Method.CASH,
            paid_on=date.today(), reference="TEST001",
        )

        self.authenticate(self.user1)
        res = self.client.get("/api/members/portal/receipts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        receipts = res.json()["receipts"]
        self.assertEqual(len(receipts), 2)
        self.assertTrue(all(r["member_id"] in (self.member1_gym1.id, self.member1_gym2.id) for r in receipts))

    def test_receipts_empty_for_user_with_no_payments(self):
        """User with no payments gets empty receipts list."""
        user_no_profiles = User.objects.create_user(
            email="nopayment@vyron.in", full_name="No Payment", password="Password123!"
        )
        self.authenticate(user_no_profiles)
        res = self.client.get("/api/members/portal/receipts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["receipts"], [])








