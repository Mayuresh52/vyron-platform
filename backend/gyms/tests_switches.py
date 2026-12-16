from decimal import Decimal
from types import SimpleNamespace

from django.test import TestCase
from trainers.views import TrainerAssignmentViewSet
from accounts.models import User
from attendance.views import AttendanceViewSet
from members.serializers import MemberSerializer
from members.views import MemberViewSet
from memberships.views import MembershipPlanViewSet, SubscriptionViewSet
from payments.views import PaymentViewSet
from reports.views import DuesReportView, RecentPaymentsView
from workouts.views import MemberWorkoutPlanViewSet, WorkoutPlanViewSet

from .models import Gym, GymMembership
from .tenancy import HasGymAccess


class SwitchCheckTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="Switch Gym")
        self.count = 0

    def allowed(self, role, method="POST", **view_attrs):
        self.count += 1
        user = User.objects.create_user(
            email=f"switch{self.count}@example.com",
            password="Pass-12345-xyz",
            full_name="Switch User",
        )
        GymMembership.objects.create(user=user, gym=self.gym, role=role)
        request = SimpleNamespace(user=user, method=method)
        return HasGymAccess().has_permission(request, SimpleNamespace(**view_attrs))

    def give(self, role, **switches):
        self.gym.role_permissions = {role: switches}
        self.gym.save()

    def test_defaults(self):
        self.assertTrue(self.allowed("receptionist", write_perm="collect_payments"))
        self.assertFalse(self.allowed("receptionist", write_perm="void_payments"))
        self.assertFalse(self.allowed("trainer", write_perm="check_in"))
        self.assertTrue(self.allowed("trainer", write_perm="build_workouts"))

    def test_owner_is_always_allowed(self):
        self.assertTrue(self.allowed("owner", write_perm="void_payments"))

    def test_owner_can_grant_and_remove(self):
        self.give("receptionist", void_payments=True, collect_payments=False)
        self.assertTrue(self.allowed("receptionist", write_perm="void_payments"))
        self.assertFalse(self.allowed("receptionist", write_perm="collect_payments"))

    def test_any_of_several_switches(self):
        perms = ("manage_plans", "add_members")
        self.assertTrue(self.allowed("receptionist", read_perm=perms, method="GET"))
        self.assertFalse(self.allowed("trainer", read_perm=perms, method="GET"))

    def test_action_switch_wins_over_method_switch(self):
        view = dict(
            write_perm="collect_payments",
            perm_by_action={"void": "void_payments"},
        )
        self.assertTrue(self.allowed("receptionist", action="create", **view))
        self.assertFalse(self.allowed("receptionist", action="void", **view))
        self.give("receptionist", void_payments=True)
        self.assertTrue(self.allowed("receptionist", action="void", **view))

    def test_real_views_use_switches(self):
        self.assertEqual(PaymentViewSet.perm_by_action["void"], "void_payments")
        self.assertEqual(SubscriptionViewSet.perm_by_action["cancel"], "void_payments")
        self.assertEqual(AttendanceViewSet.read_perm, "check_in")
        self.assertEqual(WorkoutPlanViewSet.write_perm, "build_workouts")
        self.assertEqual(MemberWorkoutPlanViewSet.write_perm, "build_workouts")
        for view in (PaymentViewSet, SubscriptionViewSet, MembershipPlanViewSet, AttendanceViewSet):
            self.assertIsNone(getattr(view, "write_roles", None))

    def test_dues_and_recent_payments_use_view_payments(self):
        for view in (DuesReportView, RecentPaymentsView):
            self.assertEqual(view.read_perm, "view_payments")
            self.assertIsNone(getattr(view, "read_roles", None))
        read = dict(read_perm="view_payments", method="GET")
        self.assertTrue(self.allowed("receptionist", **read))
        self.assertFalse(self.allowed("trainer", **read))
        self.give("receptionist", view_payments=False)
        self.assertFalse(self.allowed("receptionist", **read))
        self.assertTrue(self.allowed("owner", **read))

    def test_switch_in_one_gym_does_not_affect_another_gym(self):
        other = Gym.objects.create(name="Other Gym")
        self.give("receptionist", view_payments=False)  # Gym A switch off
        user = User.objects.create_user(
            email="other-gym@example.com",
            password="Pass-12345-xyz",
            full_name="Other User",
        )
        GymMembership.objects.create(user=user, gym=other, role="receptionist")
        request = SimpleNamespace(user=user, method="GET")
        view = SimpleNamespace(read_perm="view_payments")
        self.assertTrue(HasGymAccess().has_permission(request, view))  # Gym B unaffected
        self.assertFalse(self.allowed("receptionist", read_perm="view_payments", method="GET"))

    def test_pending_due_only_sent_with_view_payments(self):
        member = SimpleNamespace(subscriptions=SimpleNamespace(all=lambda: []))

        def due(role):
            request = SimpleNamespace(gym=self.gym, membership=SimpleNamespace(role=role))
            return MemberSerializer(context={"request": request}).get_pending_due(member)

        self.assertEqual(due("receptionist"), Decimal("0.00"))
        self.assertEqual(due("owner"), Decimal("0.00"))
        self.assertIsNone(due("trainer"))
        self.give("receptionist", view_payments=False)
        self.assertIsNone(due("receptionist"))
        self.assertEqual(due("owner"), Decimal("0.00"))

    def test_trainer_can_add_members_only_when_granted(self):
        self.assertEqual(MemberViewSet.write_perm, "add_members")
        self.assertIsNone(getattr(MemberViewSet, "write_roles", None))
        write = dict(write_perm="add_members", method="POST")
        self.assertFalse(self.allowed("trainer", **write))
        self.give("trainer", add_members=True)
        self.assertTrue(self.allowed("trainer", **write))
        self.assertTrue(self.allowed("receptionist", **write))
        self.give("receptionist", add_members=False)
        self.assertFalse(self.allowed("receptionist", **write))  

    def test_trainer_assignment_follows_manage_plans(self):
        self.assertEqual(TrainerAssignmentViewSet.write_perm, "manage_plans")
        self.assertIsNone(getattr(TrainerAssignmentViewSet, "write_roles", None))
        write = dict(write_perm="manage_plans", method="POST")
        self.assertTrue(self.allowed("receptionist", **write))
        self.assertFalse(self.allowed("trainer", **write))
        self.give("receptionist", manage_plans=False)
        self.assertFalse(self.allowed("receptionist", **write))
        self.assertTrue(self.allowed("owner", **write))           