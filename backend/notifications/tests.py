from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from memberships.models import MembershipPlan

from .models import Notification

PASSWORD = "Str0ng!Pass#2026"
PLANS = "/api/plans/"
INBOX = "/api/notifications/"


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


def make_user(email, gym, role, name=None):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=name or email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


class PlanNotificationTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.rec_a = make_user("rec-a@example.com", self.gym_a, "receptionist", "Mayuresh")
        self.trainer_a = make_user("trainer-a@example.com", self.gym_a, "trainer")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.client = APIClient()

    def as_user(self, user):
        self.client.force_login(user)

    def new_plan(self, **extra):
        data = {"name": "Quarterly", "duration_days": 90, "price": "4000.00"}
        data.update(extra)
        return self.client.post(PLANS, data, format="json")

    # ---- who may write plans ----

    def test_receptionist_can_create_and_edit_plans(self):
        self.as_user(self.rec_a)
        self.assertEqual(self.new_plan().status_code, 201)
        response = self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "1800.00"}, format="json")
        self.assertEqual(response.status_code, 200)

    def test_trainer_still_cannot_write_plans(self):
        self.as_user(self.trainer_a)
        self.assertEqual(self.new_plan().status_code, 403)
        response = self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "1.00"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(Notification.objects.count(), 0)

    def test_plans_still_cannot_be_deleted(self):
        self.as_user(self.rec_a)
        self.assertEqual(self.client.delete(f"{PLANS}{self.plan.id}/").status_code, 405)

    # ---- notifications are created ----

    def test_receptionist_creating_a_plan_notifies_the_owner(self):
        self.as_user(self.rec_a)
        self.new_plan()
        note = Notification.objects.get()
        self.assertEqual(note.gym, self.gym_a)
        self.assertEqual(note.kind, "plan_created")
        self.assertEqual(note.actor, self.rec_a)
        self.assertIn("Mayuresh", note.message)
        self.assertIn("Quarterly", note.message)
        self.assertFalse(note.is_read)

    def test_receptionist_editing_a_plan_notifies_with_the_changes(self):
        self.as_user(self.rec_a)
        self.client.patch(
            f"{PLANS}{self.plan.id}/", {"price": "1800.00", "duration_days": 45}, format="json"
        )
        note = Notification.objects.get()
        self.assertEqual(note.kind, "plan_updated")
        self.assertIn("1500.00 → ₹1800.00", note.message)
        self.assertIn("30 → 45 days", note.message)

    def test_deactivating_is_reported(self):
        self.as_user(self.rec_a)
        self.client.patch(f"{PLANS}{self.plan.id}/", {"is_active": False}, format="json")
        self.assertIn("deactivated", Notification.objects.get().message)

    def test_edit_that_changes_nothing_does_not_notify(self):
        self.as_user(self.rec_a)
        self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "1500.00"}, format="json")
        self.assertEqual(Notification.objects.count(), 0)

    def test_owner_changes_do_not_notify(self):
        self.as_user(self.owner_a)
        self.new_plan()
        self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "1800.00"}, format="json")
        self.assertEqual(Notification.objects.count(), 0)

    def test_failed_change_creates_no_notification(self):
        self.as_user(self.rec_a)
        response = self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "-5"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Notification.objects.count(), 0)

    # ---- the owner's inbox ----

    def test_owner_sees_inbox_with_unread_count(self):
        self.as_user(self.rec_a)
        self.new_plan()
        self.client.patch(f"{PLANS}{self.plan.id}/", {"price": "1800.00"}, format="json")
        self.as_user(self.owner_a)
        body = self.client.get(INBOX).json()
        self.assertEqual(body["unread"], 2)
        self.assertEqual(len(body["results"]), 2)

    def test_mark_one_and_all_read(self):
        self.as_user(self.rec_a)
        self.new_plan()
        self.new_plan(name="Yearly")
        self.as_user(self.owner_a)
        first = self.client.get(INBOX).json()["results"][0]["id"]
        self.assertEqual(self.client.post(f"{INBOX}{first}/read/").status_code, 200)
        self.assertEqual(self.client.get(INBOX).json()["unread"], 1)
        self.client.post(f"{INBOX}read-all/")
        self.assertEqual(self.client.get(INBOX).json()["unread"], 0)

    def test_only_the_owner_can_read_notifications(self):
        Notification.objects.create(gym=self.gym_a, kind="x", message="m")
        for user in (self.rec_a, self.trainer_a):
            self.as_user(user)
            self.assertEqual(self.client.get(INBOX).status_code, 403)
        self.assertIn(APIClient().get(INBOX).status_code, (401, 403))

    def test_clients_cannot_create_notifications(self):
        self.as_user(self.owner_a)
        response = self.client.post(INBOX, {"kind": "x", "message": "fake"}, format="json")
        self.assertEqual(response.status_code, 405)

    # ---- gym isolation ----

    def test_other_gyms_notifications_are_invisible_and_untouchable(self):
        theirs = Notification.objects.create(gym=self.gym_b, kind="x", message="B only")
        self.as_user(self.owner_a)
        self.assertEqual(self.client.get(INBOX).json()["results"], [])
        self.assertEqual(self.client.post(f"{INBOX}{theirs.id}/read/").status_code, 404)
        self.client.post(f"{INBOX}read-all/")
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_read)

    def test_receptionist_of_gym_a_cannot_create_notes_in_gym_b(self):
        self.as_user(self.rec_a)
        self.new_plan()
        self.assertEqual(Notification.objects.filter(gym=self.gym_b).count(), 0)
        self.as_user(self.owner_b)
        self.assertEqual(self.client.get(INBOX).json()["unread"], 0)
