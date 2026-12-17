"""Tests for paid slot booking with Razorpay integration."""

from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch
import hmac
import hashlib
import json

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import Gym, GymMembership
from members.models import Member
from memberships.models import MembershipPlan, MemberSubscription
from payments.models import OnlinePaymentOrder, Payment, Receipt
from scheduling.models import SessionSlot, SlotBooking

User = get_user_model()


class PaidSlotBookingTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Organization / gym
        from organizations.models import Organization, Location
        self.org_owner = User.objects.create_user(email='orgowner@vyron.in', full_name='Org Owner', password='Pass1234!')
        self.org = Organization.objects.create(name='FitLife HQ', owner=self.org_owner, is_active=True)
        Location.objects.create(
            organization=self.org, name="Main", is_primary=True, city="Pune"
        )
        self.gym = Gym.objects.create(name="FitLife HQ", code="fitlife-hq", organization=self.org)

        # Users
        self.member_user = User.objects.create_user(
            email="member@vyron.in", full_name="Member User", password="Pass1234!"
        )
        self.nonmember_user = User.objects.create_user(
            email="nonmember@vyron.in", full_name="Non Member", password="Pass1234!"
        )

        # Gym membership for owner
        owner = User.objects.create_user(
            email="owner@vyron.in", full_name="Gym Owner", password="Pass1234!"
        )
        GymMembership.objects.create(user=owner, gym=self.gym, role=GymMembership.Role.OWNER, is_active=True)

        # Member profile for member_user
        self.member_profile = Member.objects.create(
            gym=self.gym, full_name="Member User", phone="555-0001",
            email="member@vyron.in", user=self.member_user, cp_balance=0, is_active=True,
        )

        # Membership plan + active subscription for member_user
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price=Decimal("99.00"),
            is_active=True, bonus_cp=50,
        )
        today = timezone.now().date()
        self.subscription = MemberSubscription.objects.create(
            gym=self.gym, member=self.member_profile, plan=self.plan,
            plan_name="Monthly", price=Decimal("99.00"),
            start_date=today - timedelta(days=5), end_date=today + timedelta(days=25),
            is_cancelled=False, bonus_cp=50,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    # --- Free slot booking ---

    def test_free_slot_books_instantly(self):
        """Price=0 slot books instantly without payment."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Free Yoga", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("0.00"),
            is_active=True,
        )
        self.authenticate(self.member_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["status"], "CONFIRMED")

    # --- Member free_for_members True with active subscription ---

    def test_free_for_members_active_subscription_books_free(self):
        """free_for_members=True + active subscription = free booking."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Member Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("250.00"),
            free_for_members=True, is_active=True,
        )
        self.authenticate(self.member_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["status"], "CONFIRMED")

    # --- Non-member / no subscription must pay ---

    def test_paid_slot_non_member_requires_payment(self):
        """Price > 0 + no membership = 402 payment required."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("250.00"),
            is_active=True,
        )
        self.authenticate(self.nonmember_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_402_PAYMENT_REQUIRED)
        self.assertTrue(res.data["requires_payment"])
        self.assertEqual(res.data["payable_amount"], "250.00")

    def test_paid_slot_member_no_subscription_requires_payment(self):
        """Member without active subscription must pay for paid slot."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("250.00"),
            free_for_members=True, is_active=True,
        )
        # Cancel member's subscription
        self.subscription.is_cancelled = True
        self.subscription.save()
        self.authenticate(self.member_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_402_PAYMENT_REQUIRED)
        self.assertEqual(res.data["payable_amount"], "250.00")

    # --- Direct unpaid booking rejected ---

    def test_direct_unpaid_booking_rejected(self):
        """POST to book slot directly without payment when price > 0 returns 402."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("100.00"),
            is_active=True,
        )
        self.authenticate(self.nonmember_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_402_PAYMENT_REQUIRED)

    # --- Slot order endpoints ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    @patch("payments.online_views.create_razorpay_order")
    def test_slot_order_enforces_server_side_price(self, mock_create):
        """slot-order uses server-side slot.price; ignores client."""
        mock_create.return_value = {"id": "order_slot1", "amount": 25000}
        self.authenticate(self.nonmember_user)
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=10, price=Decimal("250.00"),
            is_active=True,
        )
        res = self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["amount"], "250.00")
        # Called with exact slot price
        args, _ = mock_create.call_args
        self.assertEqual(args[0], Decimal("250.00"))

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    @patch("payments.online_views.create_razorpay_order")
    def test_slot_order_rejects_full_slot(self, mock_create):
        """slot-order returns 400 when slot is full."""
        mock_create.return_value = {"id": "order_full", "amount": 10000}
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Full Slot", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=2, booked_count=2,
            price=Decimal("100.00"), is_active=True,
        )
        self.authenticate(self.nonmember_user)
        res = self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    @patch("payments.online_views.create_razorpay_order")
    def test_slot_order_rejects_duplicate_booking(self, mock_create):
        """slot-order returns 400 when user already booked."""
        mock_create.return_value = {"id": "order_dup", "amount": 10000}
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=5, price=Decimal("100.00"),
            is_active=True,
        )
        self.authenticate(self.nonmember_user)
        # User already has a booking
        SlotBooking.objects.create(
            slot=slot, user=self.nonmember_user, status=SlotBooking.Status.CONFIRMED
        )
        # Second order should fail
        res = self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # --- Slot verify ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    def test_slot_verify_creates_booking_payment_receipt(self):
        """Valid HMAC creates SlotBooking + Payment + Receipt atomically."""
        self.authenticate(self.nonmember_user)
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=5, price=Decimal("250.00"),
            is_active=True,
        )
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_verify1", "amount": 25000}
            self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_verify1")

        import hmac, hashlib
        sig = hmac.new(
            b"test_secret_abcdef",
            f"order_verify1|pay_verify1".encode(),
            hashlib.sha256,
        ).hexdigest()

        res = self.client.post(
            "/api/payments/online/slot-verify/",
            {
                "razorpay_order_id": "order_verify1",
                "razorpay_payment_id": "pay_verify1",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        order.refresh_from_db()
        self.assertEqual(order.status, "paid")
        self.assertEqual(order.razorpay_payment_id, "pay_verify1")
        self.assertIsNotNone(order.payment)
        self.assertIsNotNone(order.booking)

        # Exactly 1 Payment + 1 Receipt + 1 Booking
        self.assertEqual(Payment.objects.filter(reference="pay_verify1").count(), 1)
        self.assertEqual(Receipt.objects.filter(payment=order.payment).count(), 1)
        self.assertEqual(SlotBooking.objects.filter(slot=slot, user=self.nonmember_user).count(), 1)

        # Slot capacity decremented
        slot.refresh_from_db()
        self.assertEqual(slot.booked_count, 1)

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    def test_slot_verify_twice_idempotent(self):
        """Calling slot-verify twice creates 1 booking, 1 payment, 1 receipt."""
        self.authenticate(self.nonmember_user)
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=5, price=Decimal("250.00"),
            is_active=True,
        )
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_idem", "amount": 25000}
            self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_idem")

        import hmac, hashlib
        sig = hmac.new(
            b"test_secret_abcdef",
            f"order_idem|pay_idem".encode(),
            hashlib.sha256,
        ).hexdigest()

        res1 = self.client.post(
            "/api/payments/online/slot-verify/",
            {
                "razorpay_order_id": "order_idem",
                "razorpay_payment_id": "pay_idem",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertTrue(res1.data["created"])

        res2 = self.client.post(
            "/api/payments/online/slot-verify/",
            {
                "razorpay_order_id": "order_idem",
                "razorpay_payment_id": "pay_idem",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertFalse(res2.data["created"])

        self.assertEqual(Payment.objects.filter(reference="pay_idem").count(), 1)
        self.assertEqual(Receipt.objects.count(), 1)
        self.assertEqual(SlotBooking.objects.filter(slot=slot, user=self.nonmember_user).count(), 1)
        slot.refresh_from_db()
        self.assertEqual(slot.booked_count, 1)

    # --- Invalid signature ---

    def test_slot_verify_invalid_signature(self):
        """Invalid HMAC -> 400 and order stays created."""
        self.authenticate(self.nonmember_user)
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=5, price=Decimal("250.00"),
            is_active=True,
        )
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_badsig", "amount": 25000}
            self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")

        res = self.client.post(
            "/api/payments/online/slot-verify/",
            {
                "razorpay_order_id": "order_badsig",
                "razorpay_payment_id": "pay_badsig",
                "razorpay_signature": "invalid",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_badsig")
        self.assertEqual(order.status, "created")
        self.assertEqual(SlotBooking.objects.filter(slot=slot).count(), 0)

    # --- Waitlist not charged ---

    def test_waitlist_not_charged(self):
        """Full slot -> waitlist for free, no payment required."""
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Popular Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=2, price=Decimal("250.00"),
            is_active=True,
        )
        # Fill the slot with two member bookings (both free_for_members)
        # Create another member
        other_user = User.objects.create_user(
            email="other@vyron.in", full_name="Other User", password="Pass1234!"
        )
        Member.objects.create(
            gym=self.gym, full_name="Other User", phone="555-0002",
            email="other@vyron.in", user=other_user, cp_balance=0, is_active=True,
        )
        self.authenticate(self.nonmember_user)
        self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        slot.booked_count = 2
        slot.save(update_fields=['booked_count'])
        self.authenticate(other_user)
        self.client.post(f"/api/scheduling/slots/{slot.id}/book/")

        slot.booked_count = 2
        slot.save(update_fields=['booked_count'])
        # Slot is now full; non-member tries to book -> waitlist for free
        self.authenticate(self.nonmember_user)
        res = self.client.post(f"/api/scheduling/slots/{slot.id}/book/")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["status"], "WAITLISTED")
        self.assertIn("waitlist_position", res.data)

    # --- Webhook idempotency ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    def test_webhook_slot_booking_idempotent(self):
        """Webhook payment.captured settles slot booking without duplicate."""
        self.authenticate(self.nonmember_user)
        slot = SessionSlot.objects.create(
            gym=self.gym, title="Paid Class", start_time=timezone.now() + timedelta(hours=2),
            end_time=timezone.now() + timedelta(hours=3), capacity=5, price=Decimal("250.00"),
            is_active=True,
        )
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_wh", "amount": 25000}
            self.client.post("/api/payments/online/slot-order/", {"slot_id": slot.id}, format="json")
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_wh")

        import hmac, hashlib, json
        raw_payload = json.dumps({
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "order_id": "order_wh",
                        "id": "pay_wh123",
                    },
                },
            },
        })
        wh_sig = hmac.new(
            b"webhook_secret_12345",
            raw_payload.encode(),
            hashlib.sha256,
        ).hexdigest()

        res = self.client.post(
            "/api/payments/online/webhook/",
            data=raw_payload,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=wh_sig,
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, "paid")
        self.assertEqual(Payment.objects.filter(reference="pay_wh123").count(), 1)
        self.assertEqual(SlotBooking.objects.filter(slot=slot, user=self.nonmember_user).count(), 1)
        self.assertEqual(Receipt.objects.count(), 1)





