import hashlib
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership

from .models import Invitation


PASSWORD = "Str0ng!Pass#2026"

INVITATIONS_URL = "/api/staff/invitations/"
ACCEPT_URL = "/api/staff/accept-invitation/"
STAFF_URL = "/api/staff/members/"


def make_user(email, gym=None, role=None):
    user = User.objects.create_user(
        email=email,
        password=PASSWORD,
        full_name=email,
    )

    if gym and role:
        GymMembership.objects.create(
            user=user,
            gym=gym,
            role=role,
        )

    return user


def make_invitation(
    gym,
    created_by,
    email="staff@example.com",
    role=Invitation.Role.RECEPTIONIST,
    token="test-invitation-token",
    expires_at=None,
    accepted_at=None,
):
    return Invitation.objects.create(
        gym=gym,
        email=email,
        role=role,
        token_hash=hashlib.sha256(
            token.encode("utf-8")
        ).hexdigest(),
        expires_at=expires_at or (
            timezone.now() + timedelta(hours=72)
        ),
        accepted_at=accepted_at,
        created_by=created_by,
    )


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    DEFAULT_FROM_EMAIL="test@gym-saas.local",
)
class StaffApiTests(TestCase):

    def setUp(self):
        self.gym_a = Gym.objects.create(name="Gym A")
        self.gym_b = Gym.objects.create(name="Gym B")

        self.owner_a = make_user(
            "owner-a@example.com",
            self.gym_a,
            GymMembership.Role.OWNER,
        )

        self.owner_b = make_user(
            "owner-b@example.com",
            self.gym_b,
            GymMembership.Role.OWNER,
        )

        self.client = APIClient()
        self.client.force_login(self.owner_a)

    # --------------------------------------------------
    # INVITATION CREATION
    # --------------------------------------------------

    def test_owner_can_create_invitation(self):
        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "receptionist",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        invitation = Invitation.objects.get(
            email="newstaff@example.com"
        )

        self.assertEqual(invitation.gym, self.gym_a)
        self.assertEqual(invitation.created_by, self.owner_a)
        self.assertEqual(invitation.role, "receptionist")
        self.assertIsNone(invitation.accepted_at)

    def test_invitation_email_is_sent(self):
        self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "trainer",
            },
            format="json",
        )

        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(
            "newstaff@example.com",
            mail.outbox[0].to,
        )
        self.assertIn(
            "Gym A",
            mail.outbox[0].subject,
        )

    def test_invitation_token_is_hashed_in_database(self):
        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "trainer",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        invitation = Invitation.objects.get(
            email="newstaff@example.com"
        )

        body = mail.outbox[0].body
        parsed_url = urlparse(
            [
                line for line in body.splitlines()
                if "token=" in line
            ][0]
        )

        raw_token = parse_qs(parsed_url.query)["token"][0]

        expected_hash = hashlib.sha256(
            raw_token.encode("utf-8")
        ).hexdigest()

        self.assertEqual(invitation.token_hash, expected_hash)
        self.assertNotEqual(invitation.token_hash, raw_token)

    def test_invitation_expires_after_72_hours(self):
        before = timezone.now()

        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "trainer",
            },
            format="json",
        )

        after = timezone.now()

        self.assertEqual(response.status_code, 201)

        invitation = Invitation.objects.get(
            email="newstaff@example.com"
        )

        self.assertGreaterEqual(
            invitation.expires_at,
            before + timedelta(hours=72),
        )

        self.assertLessEqual(
            invitation.expires_at,
            after + timedelta(hours=72),
        )

    def test_invitation_email_is_normalized(self):
        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "  NEWSTAFF@EXAMPLE.COM  ",
                "role": "trainer",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        self.assertTrue(
            Invitation.objects.filter(
                email="newstaff@example.com"
            ).exists()
        )

    def test_invalid_invitation_role_is_rejected(self):
        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "owner",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_duplicate_pending_invitation_is_rejected(self):
        self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "trainer",
            },
            format="json",
        )

        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": "newstaff@example.com",
                "role": "receptionist",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_user_with_active_gym_membership_cannot_be_invited(self):
        existing_user = make_user(
            "existing@example.com",
            self.gym_b,
            GymMembership.Role.TRAINER,
        )

        response = self.client.post(
            INVITATIONS_URL,
            {
                "email": existing_user.email,
                "role": "trainer",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_invitation_list_only_shows_own_gym(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
            email="gym-a-staff@example.com",
        )

        make_invitation(
            self.gym_b,
            self.owner_b,
            email="gym-b-staff@example.com",
            token="gym-b-token",
        )

        response = self.client.get(INVITATIONS_URL)

        self.assertEqual(response.status_code, 200)

        emails = [item["email"] for item in response.json()]

        self.assertEqual(
            emails,
            ["gym-a-staff@example.com"],
        )

    # --------------------------------------------------
    # INVITATION ACCEPTANCE
    # --------------------------------------------------

    def test_new_user_can_accept_invitation(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
            email="newstaff@example.com",
            role=Invitation.Role.TRAINER,
        )

        client = APIClient()

        response = client.post(
            ACCEPT_URL,
            {
                "token": "test-invitation-token",
                "full_name": "New Trainer",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        user = User.objects.get(email="newstaff@example.com")

        membership = GymMembership.objects.get(
            user=user,
            gym=self.gym_a,
        )

        self.assertEqual(membership.role, "trainer")
        self.assertTrue(membership.is_active)

        invitation = Invitation.objects.get(
            email="newstaff@example.com"
        )

        self.assertIsNotNone(invitation.accepted_at)

    def test_existing_user_must_log_in_before_accepting(self):
        existing_user = make_user(
            "existing@example.com"
        )

        make_invitation(
            self.gym_a,
            self.owner_a,
            email=existing_user.email,
        )

        anonymous_client = APIClient()

        response = anonymous_client.post(
            ACCEPT_URL,
            {"token": "test-invitation-token"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)

    def test_existing_user_can_accept_after_login(self):
        existing_user = make_user(
            "existing@example.com"
        )

        make_invitation(
            self.gym_a,
            self.owner_a,
            email=existing_user.email,
        )

        client = APIClient()
        client.force_login(existing_user)

        response = client.post(
            ACCEPT_URL,
            {"token": "test-invitation-token"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.assertTrue(
            GymMembership.objects.filter(
                user=existing_user,
                gym=self.gym_a,
                role="receptionist",
                is_active=True,
            ).exists()
        )

    def test_wrong_logged_in_user_cannot_accept_invitation(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
            email="invited@example.com",
        )

        wrong_user = make_user(
            "wrong@example.com"
        )

        client = APIClient()
        client.force_login(wrong_user)

        response = client.post(
            ACCEPT_URL,
            {
                "token": "test-invitation-token",
                "full_name": "Wrong User",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_invalid_token_is_rejected(self):
        response = self.client.post(
            ACCEPT_URL,
            {
                "token": "invalid-token",
                "full_name": "New Staff",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_expired_invitation_is_rejected(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
            expires_at=timezone.now() - timedelta(minutes=1),
        )

        response = self.client.post(
            ACCEPT_URL,
            {
                "token": "test-invitation-token",
                "full_name": "New Staff",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_already_used_invitation_is_rejected(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
            accepted_at=timezone.now(),
        )

        response = self.client.post(
            ACCEPT_URL,
            {
                "token": "test-invitation-token",
                "full_name": "New Staff",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_inactive_gym_invitation_cannot_be_accepted(self):
        self.gym_a.is_active = False
        self.gym_a.save(update_fields=["is_active"])

        make_invitation(
            self.gym_a,
            self.owner_a,
        )

        response = self.client.post(
            ACCEPT_URL,
            {
                "token": "test-invitation-token",
                "full_name": "New Staff",
                "password": PASSWORD,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_new_user_requires_full_name_and_password(self):
        make_invitation(
            self.gym_a,
            self.owner_a,
        )

        client = APIClient()

        response = client.post(
            ACCEPT_URL,
            {"token": "test-invitation-token"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        self.assertFalse(
            User.objects.filter(
                email="staff@example.com"
            ).exists()
        )
    def test_user_with_active_membership_in_another_gym_is_rejected(self):
        existing_user = make_user(
            "existing@example.com",
            self.gym_b,
            GymMembership.Role.TRAINER,
        )

        make_invitation(
            self.gym_a,
            self.owner_a,
            email=existing_user.email,
        )

        client = APIClient()
        client.force_login(existing_user)

        response = client.post(
            ACCEPT_URL,
            {"token": "test-invitation-token"},
            format="json",
        )

        self.assertEqual(response.status_code, 409)

    def test_inactive_membership_can_be_reactivated(self):
        existing_user = make_user(
            "existing@example.com"
        )

        membership = GymMembership.objects.create(
            user=existing_user,
            gym=self.gym_a,
            role=GymMembership.Role.TRAINER,
            is_active=False,
        )

        make_invitation(
            self.gym_a,
            self.owner_a,
            email=existing_user.email,
            role=Invitation.Role.RECEPTIONIST,
        )

        client = APIClient()
        client.force_login(existing_user)

        response = client.post(
            ACCEPT_URL,
            {"token": "test-invitation-token"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        membership.refresh_from_db()

        self.assertTrue(membership.is_active)
        self.assertEqual(membership.role, "receptionist")

    # --------------------------------------------------
    # STAFF MANAGEMENT
    # --------------------------------------------------

    def test_owner_can_list_staff(self):
        receptionist = make_user(
            "receptionist@example.com",
            self.gym_a,
            GymMembership.Role.RECEPTIONIST,
        )

        trainer = make_user(
            "trainer@example.com",
            self.gym_a,
            GymMembership.Role.TRAINER,
        )

        response = self.client.get(STAFF_URL)

        self.assertEqual(response.status_code, 200)

        emails = [item["email"] for item in response.json()]

        self.assertCountEqual(
            emails,
            [receptionist.email, trainer.email],
        )

    def test_staff_list_does_not_include_other_gym_staff(self):
        make_user(
            "gym-b-trainer@example.com",
            self.gym_b,
            GymMembership.Role.TRAINER,
        )

        response = self.client.get(STAFF_URL)

        self.assertEqual(response.status_code, 200)

        emails = [item["email"] for item in response.json()]

        self.assertNotIn(
            "gym-b-trainer@example.com",
            emails,
        )

    def test_staff_list_does_not_include_owners(self):
        response = self.client.get(STAFF_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_owner_can_update_staff_role(self):
        receptionist = make_user(
            "receptionist@example.com",
            self.gym_a,
            GymMembership.Role.RECEPTIONIST,
        )

        membership = GymMembership.objects.get(
            user=receptionist,
            gym=self.gym_a,
        )

        response = self.client.patch(
            f"{STAFF_URL}{membership.id}/",
            {"role": "trainer"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        membership.refresh_from_db()

        self.assertEqual(membership.role, "trainer")

    def test_owner_cannot_assign_owner_role_through_staff_api(self):
        receptionist = make_user(
            "receptionist@example.com",
            self.gym_a,
            GymMembership.Role.RECEPTIONIST,
        )

        membership = GymMembership.objects.get(
            user=receptionist,
            gym=self.gym_a,
        )

        response = self.client.patch(
            f"{STAFF_URL}{membership.id}/",
            {"role": "owner"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_owner_can_deactivate_staff(self):
        trainer = make_user(
            "trainer@example.com",
            self.gym_a,
            GymMembership.Role.TRAINER,
        )

        membership = GymMembership.objects.get(
            user=trainer,
            gym=self.gym_a,
        )

        response = self.client.delete(
            f"{STAFF_URL}{membership.id}/"
        )

        self.assertEqual(response.status_code, 200)

        membership.refresh_from_db()

        self.assertFalse(membership.is_active)

    def test_deactivated_staff_cannot_be_deactivated_again(self):
        trainer = make_user(
            "trainer@example.com",
            self.gym_a,
            GymMembership.Role.TRAINER,
        )

        membership = GymMembership.objects.get(
            user=trainer,
            gym=self.gym_a,
        )

        membership.is_active = False
        membership.save(update_fields=["is_active"])

        response = self.client.delete(
            f"{STAFF_URL}{membership.id}/"
        )

        self.assertEqual(response.status_code, 400)

    def test_cannot_modify_staff_from_another_gym(self):
        trainer = make_user(
            "gym-b-trainer@example.com",
            self.gym_b,
            GymMembership.Role.TRAINER,
        )

        membership = GymMembership.objects.get(
            user=trainer,
            gym=self.gym_b,
        )

        response = self.client.patch(
            f"{STAFF_URL}{membership.id}/",
            {"role": "receptionist"},
            format="json",
        )

        self.assertEqual(response.status_code, 404)

        membership.refresh_from_db()

        self.assertEqual(membership.role, "trainer")

    def test_cannot_deactivate_owner_through_staff_api(self):
        response = self.client.delete(
            f"{STAFF_URL}{GymMembership.objects.get(user=self.owner_a).id}/"
        )

        self.assertEqual(response.status_code, 404)

    # --------------------------------------------------
    # INVITATION REVOCATION
    # --------------------------------------------------

    def test_owner_can_revoke_invitation(self):
        invitation = make_invitation(
            self.gym_a,
            self.owner_a,
        )

        response = self.client.delete(
            f"{INVITATIONS_URL}{invitation.id}/"
        )

        self.assertEqual(response.status_code, 200)

        self.assertFalse(
            Invitation.objects.filter(
                pk=invitation.pk
            ).exists()
        )

    def test_cannot_revoke_accepted_invitation(self):
        invitation = make_invitation(
            self.gym_a,
            self.owner_a,
            accepted_at=timezone.now(),
        )

        response = self.client.delete(
            f"{INVITATIONS_URL}{invitation.id}/"
        )

        self.assertEqual(response.status_code, 400)

        self.assertTrue(
            Invitation.objects.filter(
                pk=invitation.pk
            ).exists()
        )

    def test_cannot_revoke_another_gyms_invitation(self):
        invitation = make_invitation(
            self.gym_b,
            self.owner_b,
            email="gym-b-staff@example.com",
            token="gym-b-token",
        )

        response = self.client.delete(
            f"{INVITATIONS_URL}{invitation.id}/"
        )

        self.assertEqual(response.status_code, 404)

        self.assertTrue(
            Invitation.objects.filter(
                pk=invitation.pk
            ).exists()
        )

    # --------------------------------------------------
    # ROLE PERMISSIONS
    # --------------------------------------------------

    def test_receptionist_cannot_manage_staff(self):
        receptionist = make_user(
            "receptionist@example.com",
            self.gym_a,
            GymMembership.Role.RECEPTIONIST,
        )

        client = APIClient()
        client.force_login(receptionist)

        self.assertEqual(
            client.get(STAFF_URL).status_code,
            403,
        )

        self.assertEqual(
            client.get(INVITATIONS_URL).status_code,
            403,
        )

    def test_trainer_cannot_manage_staff(self):
        trainer = make_user(
            "trainer@example.com",
            self.gym_a,
            GymMembership.Role.TRAINER,
        )

        client = APIClient()
        client.force_login(trainer)

        self.assertEqual(
            client.get(STAFF_URL).status_code,
            403,
        )

        self.assertEqual(
            client.post(
                INVITATIONS_URL,
                {
                    "email": "another@example.com",
                    "role": "trainer",
                },
                format="json",
            ).status_code,
            403,
        )

    def test_anonymous_user_cannot_manage_staff(self):
        client = APIClient()

        self.assertIn(
            client.get(STAFF_URL).status_code,
            (401, 403),
        )

        self.assertIn(
            client.get(INVITATIONS_URL).status_code,
            (401, 403),
        )