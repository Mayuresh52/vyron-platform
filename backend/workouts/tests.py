from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from trainers.models import TrainerAssignment

from .models import MemberWorkoutPlan, WorkoutPlan, WorkoutPlanItem

PASSWORD = "Str0ng!Pass#2026"
PLANS = "/api/workout-plans/"
ASSIGNED = "/api/member-workout-plans/"

ITEMS = [
    {"day": 1, "order": 1, "exercise": "Squat", "sets": 3, "reps": "10", "notes": ""},
    {"day": 1, "order": 2, "exercise": "Bench press", "sets": 4, "reps": "8-12", "notes": "slow"},
]


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


def rows(response):
    body = response.json()
    return body["results"] if isinstance(body, dict) else body


class WorkoutTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.rec_a = make_user("rec-a@example.com", self.gym_a, "receptionist")
        self.trainer_a = make_user("trainer-a@example.com", self.gym_a, "trainer")
        self.trainer_a2 = make_user("trainer-a2@example.com", self.gym_a, "trainer")
        self.tm_a = self.trainer_a.memberships.get()
        self.tm_a2 = self.trainer_a2.memberships.get()

        self.member_1 = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_2 = Member.objects.create(
            gym=self.gym_a, full_name="Amit Sharma", phone="9876543211"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        # trainer_a looks after member_1, trainer_a2 after member_2
        for member, trainer in ((self.member_1, self.tm_a), (self.member_2, self.tm_a2)):
            TrainerAssignment.objects.create(
                gym=self.gym_a, member=member, trainer=trainer, assigned_by=self.owner_a
            )

        self.template = self.make_template(self.gym_a, self.owner_a, "Beginner")
        self.template_b = self.make_template(self.gym_b, self.owner_b, "B plan")
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def make_template(self, gym, user, name):
        plan = WorkoutPlan.objects.create(gym=gym, name=name, created_by=user)
        for item in ITEMS:
            WorkoutPlanItem.objects.create(plan=plan, **item)
        return plan

    def assign(self, member=None, plan=None, **extra):
        data = {"member": (member or self.member_1).id, "plan": (plan or self.template).id}
        data.update(extra)
        return self.client.post(ASSIGNED, data, format="json")

    # ---- templates ----

    def test_owner_creates_template_with_items(self):
        response = self.client.post(
            PLANS, {"name": "Strength", "goal": "Bulk", "items": ITEMS}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(len(body["items"]), 2)
        plan = WorkoutPlan.objects.get(pk=body["id"])
        self.assertEqual(plan.gym, self.gym_a)
        self.assertEqual(plan.created_by, self.owner_a)

    def test_trainer_can_create_template(self):
        self.client.force_login(self.trainer_a)
        response = self.client.post(PLANS, {"name": "T plan", "items": ITEMS}, format="json")
        self.assertEqual(response.status_code, 201)

    def test_receptionist_can_read_but_not_write_templates(self):
        self.client.force_login(self.rec_a)
        self.assertEqual(self.client.get(PLANS).status_code, 200)
        self.assertEqual(self.client.post(PLANS, {"name": "X"}, format="json").status_code, 403)
        self.assertEqual(
            self.client.patch(f"{PLANS}{self.template.id}/", {"name": "X"}, format="json").status_code,
            403,
        )

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(PLANS).status_code, (401, 403))
        self.assertIn(APIClient().get(ASSIGNED).status_code, (401, 403))

    def test_patch_replaces_items(self):
        new_items = [{"day": 2, "order": 1, "exercise": "Deadlift", "sets": 5, "reps": "5"}]
        response = self.client.patch(
            f"{PLANS}{self.template.id}/", {"items": new_items}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([i.exercise for i in self.template.items.all()], ["Deadlift"])

    def test_patch_without_items_keeps_them(self):
        self.client.patch(f"{PLANS}{self.template.id}/", {"name": "Renamed"}, format="json")
        self.template.refresh_from_db()
        self.assertEqual(self.template.name, "Renamed")
        self.assertEqual(self.template.items.count(), 2)

    def test_templates_cannot_be_deleted_but_can_be_archived(self):
        url = f"{PLANS}{self.template.id}/"
        self.assertEqual(self.client.delete(url).status_code, 405)
        self.assertEqual(self.client.patch(url, {"is_active": False}, format="json").status_code, 200)
        ids = {r["id"] for r in rows(self.client.get(PLANS, {"is_active": "true"}))}
        self.assertNotIn(self.template.id, ids)

    def test_item_validation(self):
        bad_sets = [{"day": 1, "exercise": "Squat", "sets": 0, "reps": "10"}]
        bad_day = [{"day": 0, "exercise": "Squat", "sets": 3, "reps": "10"}]
        too_many = [{"day": 1, "exercise": f"E{i}", "sets": 3, "reps": "10"} for i in range(101)]
        for items in (bad_sets, bad_day, too_many):
            response = self.client.post(PLANS, {"name": "Bad", "items": items}, format="json")
            self.assertEqual(response.status_code, 400)

    def test_other_gyms_templates_are_invisible_and_untouchable(self):
        listed = {r["id"] for r in rows(self.client.get(PLANS))}
        self.assertEqual(listed, {self.template.id})
        url = f"{PLANS}{self.template_b.id}/"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.patch(url, {"name": "Hacked"}, format="json").status_code, 404)
        self.template_b.refresh_from_db()
        self.assertEqual(self.template_b.name, "B plan")

    def test_server_controls_template_protected_fields(self):
        response = self.client.post(
            PLANS,
            {"name": "P", "gym": self.gym_b.id, "created_by": self.owner_b.id},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        plan = WorkoutPlan.objects.get(pk=response.json()["id"])
        self.assertEqual(plan.gym, self.gym_a)
        self.assertEqual(plan.created_by, self.owner_a)

    # ---- assigning to members ----

    def test_owner_assigns_and_contents_are_copied(self):
        response = self.assign()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["name"], "Beginner")
        self.assertEqual(len(body["items"]), 2)
        self.assertEqual(body["start_date"], gym_today(self.gym_a).isoformat())
        self.assertTrue(body["is_active"])
        record = MemberWorkoutPlan.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.assigned_by, self.owner_a)
        self.assertEqual(record.source_plan, self.template)

    def test_later_template_edits_do_not_change_assigned_plan(self):
        plan_id = self.assign().json()["id"]
        self.client.patch(
            f"{PLANS}{self.template.id}/",
            {"name": "Changed", "items": [{"day": 1, "exercise": "Run", "sets": 1, "reps": "1"}]},
            format="json",
        )
        record = MemberWorkoutPlan.objects.get(pk=plan_id)
        self.assertEqual(record.name, "Beginner")
        self.assertEqual([i["exercise"] for i in record.items], ["Squat", "Bench press"])

    def test_new_assignment_ends_the_old_one(self):
        first = self.assign().json()["id"]
        other = self.make_template(self.gym_a, self.owner_a, "Second")
        self.assertEqual(self.assign(plan=other).status_code, 201)
        self.assertEqual(MemberWorkoutPlan.objects.count(), 2)
        old = MemberWorkoutPlan.objects.get(pk=first)
        self.assertFalse(old.is_active)
        self.assertIsNotNone(old.ended_at)
        self.assertEqual(MemberWorkoutPlan.objects.filter(is_active=True).count(), 1)

    def test_database_enforces_one_active_plan_per_member(self):
        self.assign()
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                MemberWorkoutPlan.objects.create(
                    gym=self.gym_a, member=self.member_1, name="x", items=[],
                    assigned_by=self.owner_a, start_date=gym_today(self.gym_a),
                )

    def test_receptionist_cannot_assign(self):
        self.client.force_login(self.rec_a)
        self.assertEqual(self.assign().status_code, 403)
        self.assertEqual(MemberWorkoutPlan.objects.count(), 0)

    def test_trainer_can_assign_to_own_member_only(self):
        self.client.force_login(self.trainer_a)
        self.assertEqual(self.assign(member=self.member_1).status_code, 201)
        refused = self.assign(member=self.member_2)
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(MemberWorkoutPlan.objects.count(), 1)

    def test_trainer_cannot_assign_after_being_unassigned(self):
        TrainerAssignment.objects.filter(member=self.member_1).update(is_active=False)
        self.client.force_login(self.trainer_a)
        self.assertEqual(self.assign(member=self.member_1).status_code, 400)

    def test_cannot_use_other_gyms_member_or_template(self):
        self.assertEqual(self.assign(member=self.member_b).status_code, 400)
        self.assertEqual(self.assign(plan=self.template_b).status_code, 400)
        self.assertEqual(MemberWorkoutPlan.objects.count(), 0)

    def test_archived_template_and_inactive_member_are_refused(self):
        self.template.is_active = False
        self.template.save()
        self.assertEqual(self.assign().status_code, 400)
        self.template.is_active = True
        self.template.save()
        self.member_1.is_active = False
        self.member_1.save()
        self.assertEqual(self.assign().status_code, 400)

    def test_server_controls_assignment_protected_fields(self):
        response = self.assign(
            gym=self.gym_b.id, assigned_by=self.owner_b.id, is_active=False,
            name="Fake", items=[],
        )
        self.assertEqual(response.status_code, 201)
        record = MemberWorkoutPlan.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.assigned_by, self.owner_a)
        self.assertTrue(record.is_active)
        self.assertEqual(record.name, "Beginner")
        self.assertEqual(len(record.items), 2)

    # ---- viewing, ending, isolation ----

    def test_cannot_edit_or_delete_assigned_plans(self):
        plan_id = self.assign().json()["id"]
        url = f"{ASSIGNED}{plan_id}/"
        self.assertEqual(self.client.delete(url).status_code, 405)
        self.assertEqual(self.client.patch(url, {"name": "X"}, format="json").status_code, 405)

    def test_end_plan_once(self):
        plan_id = self.assign().json()["id"]
        url = f"{ASSIGNED}{plan_id}/end/"
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["is_active"])
        self.assertEqual(self.client.post(url).status_code, 400)

    def test_trainer_sees_and_ends_only_own_members_plans(self):
        mine = self.assign(member=self.member_1).json()["id"]
        theirs = self.assign(member=self.member_2).json()["id"]
        self.client.force_login(self.trainer_a)
        self.assertEqual([r["id"] for r in rows(self.client.get(ASSIGNED))], [mine])
        self.assertEqual(self.client.get(f"{ASSIGNED}{theirs}/").status_code, 404)
        self.assertEqual(self.client.post(f"{ASSIGNED}{theirs}/end/").status_code, 404)
        self.assertEqual(self.client.post(f"{ASSIGNED}{mine}/end/").status_code, 200)

    def test_trainer_loses_sight_after_unassign(self):
        self.assign(member=self.member_1)
        TrainerAssignment.objects.filter(member=self.member_1).update(is_active=False)
        self.client.force_login(self.trainer_a)
        self.assertEqual(rows(self.client.get(ASSIGNED)), [])

    def test_receptionist_can_view_assigned_plans(self):
        self.assign()
        self.client.force_login(self.rec_a)
        self.assertEqual(len(rows(self.client.get(ASSIGNED))), 1)

    def test_filters(self):
        first = self.assign(member=self.member_1).json()["id"]
        second = self.assign(member=self.member_2).json()["id"]
        self.client.post(f"{ASSIGNED}{first}/end/")

        def ids(**params):
            return {r["id"] for r in rows(self.client.get(ASSIGNED, params))}

        self.assertEqual(ids(is_active="true"), {second})
        self.assertEqual(ids(is_active="false"), {first})
        self.assertEqual(ids(member=self.member_1.id), {first})

    def test_other_gyms_assigned_plans_are_invisible(self):
        theirs = MemberWorkoutPlan.objects.create(
            gym=self.gym_b, member=self.member_b, name="B", items=[],
            assigned_by=self.owner_b, start_date=gym_today(self.gym_b),
        )
        self.assertEqual(rows(self.client.get(ASSIGNED)), [])
        self.assertEqual(self.client.get(f"{ASSIGNED}{theirs.id}/").status_code, 404)
        self.assertEqual(self.client.post(f"{ASSIGNED}{theirs.id}/end/").status_code, 404)
        theirs.refresh_from_db()
        self.assertTrue(theirs.is_active)