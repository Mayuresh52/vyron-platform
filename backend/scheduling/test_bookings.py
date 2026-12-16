"""Tests for SlotBooking API (/api/scheduling/slots/<id>/book/, /api/scheduling/bookings/<id>/cancel/, /api/scheduling/my-bookings/)."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import Gym, GymMembership
from members.models import Member
from organizations.models import Organization
from scheduling.models import SessionSlot, SlotBooking
from sports.models import Sport

User = get_user_model()


class SlotBookingTest(TestCase):
    """Tests for SlotBooking CRUD and waitlist flow."""

    def setUp(self):
        self.client = APIClient()

        self.owner1 = User.objects.create_user(
            email="owner1@vyron.in", full_name="Owner One", password="Password123!"
        )
        self.owner2 = User.objects.create_user(
            email="owner2@vyron.in", full_name="Owner Two", password="Password123!"
        )
        self.member_user = User.objects.create_user(
            email="member@vyron.in", full_name="Member User", password="Password123!"
        )
        self.other_user = User.objects.create_user(
            email="other@vyron.in", full_name="Other User", password="Password123!"
        )

        self.org1 = Organization.objects.create(
            name="FitLife Downtown", owner=self.owner1, is_active=True
        )
        self.org2 = Organization.objects.create(
            name="PowerGym Central", owner=self.owner2, is_active=True
        )

        self.gym1 = Gym.objects.create(name="FitLife Main", organization=self.org1)
        self.gym2 = Gym.objects.create(name="PowerGym Main", organization=self.org2)

        GymMembership.objects.create(
            user=self.owner1,
            gym=self.gym1,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )
        GymMembership.objects.create(
            user=self.owner2,
            gym=self.gym2,
            role=GymMembership.Role.OWNER,
            is_active=True,
        )

        self.member_profile = Member.objects.create(
            gym=self.gym1,
            full_name="Member User",
            phone="9876543210",
            user=self.member_user,
            cp_balance=50,
            is_active=True,
        )

        self.sport, _ = Sport.objects.get_or_create(
            slug="crossfit", defaults={"name": "CrossFit", "category": "FITNESS"}
        )

        self.now = timezone.now()
        self.future = self.now + timedelta(hours=3)
        self.past = self.now - timedelta(hours=3)

        self.slot1 = SessionSlot.objects.create(
            gym=self.gym1,
            sport=self.sport,
            title="Morning WOD",
            start_time=self.future,
            end_time=self.future + timedelta(hours=1),
            capacity=5,
            booked_count=0,
            is_active=True,
        )
        self.slot2 = SessionSlot.objects.create(
            gym=self.gym1,
            sport=self.sport,
            title="Evening WOD",
            start_time=self.future + timedelta(hours=5),
            end_time=self.future + timedelta(hours=6),
            capacity=1,
            booked_count=0,
            is_active=True,
        )
        self.slot3 = SessionSlot.objects.create(
            gym=self.gym1,
            sport=self.sport,
            title="Afternoon WOD",
            start_time=self.past,
            end_time=self.past + timedelta(hours=1),
            capacity=5,
            booked_count=1,
            is_active=True,
        )

    def _auth(self, user):
        self.client.force_authenticate(user=user)

    def test_unauthenticated_booking_and_cancel_rejected(self):
        res_book = self.client.post(f"/api/scheduling/slots/{self.slot1.id}/book/", {})
        self.assertIn(
            res_book.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

        res_cancel = self.client.post("/api/scheduling/bookings/1/cancel/", {})
        self.assertIn(
            res_cancel.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

    def test_booking_open_slot_creates_confirmed_booking(self):
        self._auth(self.member_user)
        res = self.client.post(
            f"/api/scheduling/slots/{self.slot1.id}/book/", {}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        booking = SlotBooking.objects.get(user=self.member_user, slot=self.slot1)
        self.assertEqual(booking.status, "CONFIRMED")
        self.assertEqual(booking.member_id, self.member_profile.id)

        self.slot1.refresh_from_db()
        self.assertEqual(self.slot1.booked_count, 1)
        self.assertEqual(self.slot1.spots_left, 4)

    def test_booking_full_slot_places_on_waitlist(self):
        # First user fills slot2 (capacity=1)
        self._auth(self.member_user)
        first = self.client.post(
            f"/api/scheduling/slots/{self.slot2.id}/book/", {}, format="json"
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        # Second user gets waitlisted
        self._auth(self.other_user)
        second = self.client.post(
            f"/api/scheduling/slots/{self.slot2.id}/book/", {}, format="json"
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)

        booking = SlotBooking.objects.get(user=self.other_user, slot=self.slot2)
        self.assertEqual(booking.status, "WAITLISTED")

        self.slot2.refresh_from_db()
        self.assertEqual(self.slot2.booked_count, 1)
        self.assertEqual(self.slot2.spots_left, 0)

    def test_duplicate_active_booking_returns_409(self):
        self._auth(self.member_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot1.id}/book/", {}, format="json"
        )
        res = self.client.post(
            f"/api/scheduling/slots/{self.slot1.id}/book/", {}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)

    def test_cancel_confirmed_with_waitlist_promotes_to_confirmed(self):
        # User 1 books slot2 (capacity=1) -> CONFIRMED
        self._auth(self.member_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot2.id}/book/", {}, format="json"
        )
        confirmed_bk = SlotBooking.objects.get(
            slot=self.slot2, user=self.member_user, status="CONFIRMED"
        )

        # User 2 books slot2 -> WAITLISTED
        self._auth(self.other_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot2.id}/book/", {}, format="json"
        )
        waitlisted_bk = SlotBooking.objects.get(
            slot=self.slot2, user=self.other_user, status="WAITLISTED"
        )

        # User 1 cancels -> User 2 promoted to CONFIRMED, booked_count stays 1
        self._auth(self.member_user)
        cancel_res = self.client.post(
            f"/api/scheduling/bookings/{confirmed_bk.id}/cancel/", {}, format="json"
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)

        confirmed_bk.refresh_from_db()
        waitlisted_bk.refresh_from_db()
        self.slot2.refresh_from_db()

        self.assertEqual(confirmed_bk.status, "CANCELLED")
        self.assertEqual(waitlisted_bk.status, "CONFIRMED")
        self.assertEqual(self.slot2.booked_count, 1)

    def test_cancel_confirmed_no_waitlist_decrements_booked_count(self):
        self._auth(self.member_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot1.id}/book/", {}, format="json"
        )
        booking = SlotBooking.objects.get(
            user=self.member_user, slot=self.slot1, status="CONFIRMED"
        )

        cancel_res = self.client.post(
            f"/api/scheduling/bookings/{booking.id}/cancel/", {}, format="json"
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)

        self.slot1.refresh_from_db()
        self.assertEqual(self.slot1.booked_count, 0)

    def test_booking_or_cancelling_past_slot_returns_400(self):
        self._auth(self.member_user)
        res_book = self.client.post(
            f"/api/scheduling/slots/{self.slot3.id}/book/", {}, format="json"
        )
        self.assertEqual(res_book.status_code, status.HTTP_400_BAD_REQUEST)

        past_booking = SlotBooking.objects.create(
            slot=self.slot3,
            user=self.member_user,
            member=self.member_profile,
            status="CONFIRMED",
        )
        res_cancel = self.client.post(
            f"/api/scheduling/bookings/{past_booking.id}/cancel/", {}, format="json"
        )
        self.assertEqual(res_cancel.status_code, status.HTTP_400_BAD_REQUEST)

    def test_my_bookings_returns_only_auth_user_bookings(self):
        self._auth(self.member_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot1.id}/book/", {}, format="json"
        )

        self._auth(self.other_user)
        self.client.post(
            f"/api/scheduling/slots/{self.slot2.id}/book/", {}, format="json"
        )

        self._auth(self.member_user)
        res = self.client.get("/api/scheduling/my-bookings/", format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["slot_id"], self.slot1.id)
        self.assertEqual(res.data[0]["status"], "CONFIRMED")