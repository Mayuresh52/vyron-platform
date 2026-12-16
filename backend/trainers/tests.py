from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from members.models import Member

from .models import TrainerAssignment

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/trainer-assignments/"
MEMBERS_URL = "/api/members/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


def membership_of(user):
    return user.memberships.get()


def rows(response):
    """List endpoints may or may not be paginated; handle both."""
    body = response.json()
    return body["results"] if isinstance(body, dict) else body


class TrainerAssignmentTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.rec_a = make_user("rec-a@example.com", self.gym_a, "receptionist")
        self.trainer_a = make_user("trainer-a@example.com", self.gym_a, "trainer")
        self.trainer_a2 = make_user("trainer-a2@example.com", self.gym_a, "trainer")
        self.trainer_b = make_user("trainer-b@example.com", self.gym_b, "trainer")
        self.tm_a = membership_of(self.trainer_a)
        self.tm_a2 = membership_of(self.trainer_a2)
        self.tm_b = membership_of(self.trainer_b)

        self.member_1 = Member.objects.create(
            gym=self.gym_a, full_name="Rahul Patil", phone="9876543210"
        )
        self.member_2 = Member.objects.create(
            gym=self.gym_a, full_name="Amit Sharma", phone="9876543211"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def assign(self, member=None, trainer=None, **extra):
        data = {
            "member": (member or self.member_1).id,
            "trainer": (trainer or self.tm_a).id,
        }
        data.update(extra)
        return self.client.post(URL, data, format="json")

    def make_assignment(self, member=None, trainer=None, gym=None, by=None):
        return TrainerAssignment.objects.create(
            gym=gym or self.gym_a,
            member=member or self.member_1,
            trainer=trainer or self.tm_a,
            assigned_by=by or self.owner_a,
        )

    # ---- assigning ----

    def test_owner_can_assign(self):
        response = self.assign()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["member_name"], "Rahul Patil")
        self.assertEqual(body["trainer_email"], "trainer-a@example.com")
        self.assertTrue(body["is_active"])
        record = TrainerAssignment.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.assigned_by, self.owner_a)

    def test_receptionist_can_assign(self):
        self.client.force_login(self.rec_a)
        self.assertEqual(self.assign().status_code, 201)

    def test_trainer_cannot_assign_or_unassign(self):
        assignment = self.make_assignment()
        self.client.force_login(self.trainer_a)
        self.assertEqual(self.assign(self.member_2).status_code, 403)
        self.assertEqual(
            self.client.post(f"{URL}{assignment.id}/unassign/").status_code, 403
        )
        assignment.refresh_from_db()
        self.assertTrue(assignment.is_active)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_cannot_assign_other_gyms_member(self):
        response = self.assign(member=self.member_b)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(TrainerAssignment.objects.count(), 0)

    def test_cannot_use_other_gyms_trainer(self):
        response = self.assign(trainer=self.tm_b)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(TrainerAssignment.objects.count(), 0)

    def test_receptionist_is_not_assignable_as_trainer(self):
        response = self.assign(trainer=membership_of(self.rec_a))
        self.assertEqual(response.status_code, 400)
        self.assertEqual(TrainerAssignment.objects.count(), 0)

    def test_deactivated_trainer_is_not_assignable(self):
        self.tm_a.is_active = False
        self.tm_a.save()
        self.assertEqual(self.assign().status_code, 400)
        self.assertEqual(TrainerAssignment.objects.count(), 0)

    def test_deactivated_member_is_not_assignable(self):
        self.member_1.is_active = False
        self.member_1.save()
        self.assertEqual(self.assign().status_code, 400)

    def test_member_cannot_have_two_active_trainers(self):
        self.assertEqual(self.assign().status_code, 201)
        second = self.assign(trainer=self.tm_a2)
        self.assertEqual(second.status_code, 400)
        self.assertEqual(TrainerAssignment.objects.count(), 1)

    def test_database_enforces_one_active_trainer(self):
        self.make_assignment()
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.make_assignment(trainer=self.tm_a2)

    def test_server_controls_protected_fields(self):
        response = self.assign(
            gym=self.gym_b.id,
            assigned_by=self.owner_b.id,
            is_active=False,
            unassigned_at="2000-01-01T00:00:00Z",
        )
        self.assertEqual(response.status_code, 201)
        record = TrainerAssignment.objects.get()
        self.assertEqual(record.gym, self.gym_a)
        self.assertEqual(record.assigned_by, self.owner_a)
        self.assertTrue(record.is_active)
        self.assertIsNone(record.unassigned_at)

    # ---- unassigning ----

    def test_unassign_keeps_history_and_frees_the_member(self):
        assignment_id = self.assign().json()["id"]
        response = self.client.post(f"{URL}{assignment_id}/unassign/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["is_active"])
        record = TrainerAssignment.objects.get(pk=assignment_id)
        self.assertFalse(record.is_active)
        self.assertIsNotNone(record.unassigned_at)
        # The member can now get a new trainer, and history is kept.
        self.assertEqual(self.assign(trainer=self.tm_a2).status_code, 201)
        self.assertEqual(TrainerAssignment.objects.count(), 2)

    def test_unassign_twice_is_refused(self):
        assignment = self.make_assignment()
        url = f"{URL}{assignment.id}/unassign/"
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(self.client.post(url).status_code, 400)

    def test_cannot_delete_or_edit_assignments(self):
        assignment = self.make_assignment()
        url = f"{URL}{assignment.id}/"
        self.assertEqual(self.client.delete(url).status_code, 405)
        self.assertEqual(
            self.client.patch(url, {"trainer": self.tm_a2.id}, format="json").status_code,
            405,
        )

    # ---- gym isolation ----

    def test_other_gyms_assignments_are_invisible(self):
        mine = self.make_assignment()
        theirs = self.make_assignment(
            member=self.member_b, trainer=self.tm_b, gym=self.gym_b, by=self.owner_b
        )
        listed = rows(self.client.get(URL))
        self.assertEqual([r["id"] for r in listed], [mine.id])
        self.assertEqual(self.client.get(f"{URL}{theirs.id}/").status_code, 404)

    def test_cannot_unassign_other_gyms_assignment(self):
        theirs = self.make_assignment(
            member=self.member_b, trainer=self.tm_b, gym=self.gym_b, by=self.owner_b
        )
        response = self.client.post(f"{URL}{theirs.id}/unassign/")
        self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertTrue(theirs.is_active)

    # ---- listing and the trainers dropdown ----

    def test_trainer_sees_only_own_assignments(self):
        mine = self.make_assignment(member=self.member_1, trainer=self.tm_a)
        self.make_assignment(member=self.member_2, trainer=self.tm_a2)
        self.client.force_login(self.trainer_a)
        listed = rows(self.client.get(URL))
        self.assertEqual([r["id"] for r in listed], [mine.id])

    def test_filters(self):
        a1 = self.make_assignment(member=self.member_1, trainer=self.tm_a)
        a2 = self.make_assignment(member=self.member_2, trainer=self.tm_a2)
        a2.is_active = False
        a2.save()

        def ids(**params):
            return {r["id"] for r in rows(self.client.get(URL, params))}

        self.assertEqual(ids(is_active="true"), {a1.id})
        self.assertEqual(ids(is_active="false"), {a2.id})
        self.assertEqual(ids(member=self.member_2.id), {a2.id})
        self.assertEqual(ids(trainer=self.tm_a.id), {a1.id})

    def test_trainers_dropdown_lists_only_active_trainers_of_this_gym(self):
        inactive = make_user("old-trainer@example.com", self.gym_a, "trainer")
        old = membership_of(inactive)
        old.is_active = False
        old.save()
        response = self.client.get(f"{URL}trainers/")
        self.assertEqual(response.status_code, 200)
        emails = {r["email"] for r in response.json()}
        self.assertEqual(emails, {"trainer-a@example.com", "trainer-a2@example.com"})

    def test_trainer_cannot_use_trainers_dropdown(self):
        self.client.force_login(self.trainer_a)
        self.assertEqual(self.client.get(f"{URL}trainers/").status_code, 403)

    # ---- the trainer's members list ----

    def test_trainer_sees_only_assigned_members(self):
        self.make_assignment(member=self.member_1, trainer=self.tm_a)
        self.make_assignment(member=self.member_2, trainer=self.tm_a2)
        self.client.force_login(self.trainer_a)
        listed = rows(self.client.get(MEMBERS_URL))
        self.assertEqual([r["id"] for r in listed], [self.member_1.id])
        # An unassigned or someone else's member is simply not found.
        self.assertEqual(
            self.client.get(f"{MEMBERS_URL}{self.member_2.id}/").status_code, 404
        )
        self.assertEqual(
            self.client.get(f"{MEMBERS_URL}{self.member_1.id}/").status_code, 200
        )

    def test_trainer_loses_access_after_unassign(self):
        assignment = self.make_assignment(member=self.member_1, trainer=self.tm_a)
        assignment.is_active = False
        assignment.save()
        self.client.force_login(self.trainer_a)
        self.assertEqual(rows(self.client.get(MEMBERS_URL)), [])

    def test_trainer_with_no_members_sees_nothing(self):
        self.client.force_login(self.trainer_a)
        self.assertEqual(rows(self.client.get(MEMBERS_URL)), [])

    def test_owner_and_receptionist_still_see_all_members(self):
        for user in (self.owner_a, self.rec_a):
            self.client.force_login(user)
            ids = {r["id"] for r in rows(self.client.get(MEMBERS_URL))}
            self.assertEqual(ids, {self.member_1.id, self.member_2.id})

    def test_trainer_still_cannot_modify_members(self):
        self.make_assignment(member=self.member_1, trainer=self.tm_a)
        self.client.force_login(self.trainer_a)
        response = self.client.patch(
            f"{MEMBERS_URL}{self.member_1.id}/", {"full_name": "Hacked"}, format="json"
        )
        self.assertEqual(response.status_code, 403)