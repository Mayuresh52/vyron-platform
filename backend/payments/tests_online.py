"""Tests for Razorpay online payments: create-order, verify, webhook, idempotency."""

import json
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from gyms.models import GymMembership
from memberships.models import MembershipPlan, MemberSubscription
from payments.models import OnlinePaymentOrder, Payment, Receipt

from members.models import Member

User = get_user_model()


class OnlinePaymentTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Organization / gym
        from organizations.models import Organization
        from organizations.models import Location

        self.org_owner = User.objects.create_user(email='orgowner@vyron.in', full_name='Org Owner', password='Password123!')
        self.org = Organization.objects.create(name='FitLife HQ', owner=self.org_owner, is_active=True)
        Location.objects.create(
            organization=self.org, name="Main", is_primary=True, city="Pune"
        )
        from gyms.models import Gym
        self.gym = Gym.objects.create(name="FitLife HQ", code="fitlife-hq", organization=self.org)

        # Users
        self.user1 = User.objects.create_user(
            email="u1@vyron.in", full_name="User One", password="Pass1234!"
        )
        self.user2 = User.objects.create_user(
            email="u2@vyron.in", full_name="User Two", password="Pass1234!"
        )

        # Gym memberships
        GymMembership.objects.create(user=self.user1, gym=self.gym, role=GymMembership.Role.OWNER, is_active=True)
        GymMembership.objects.create(user=self.user2, gym=self.gym, role=GymMembership.Role.OWNER, is_active=True)

        # Member profiles claimed by each user
        self.member1 = Member.objects.create(
            gym=self.gym, full_name="User One", phone="555-0001",
            email="u1@vyron.in", user=self.user1, cp_balance=0, is_active=True,
        )
        self.member2 = Member.objects.create(
            gym=self.gym, full_name="User Two", phone="555-0002",
            email="u2@vyron.in", user=self.user2, cp_balance=0, is_active=True,
        )

        # Membership plan + active subscription for member1
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price=Decimal("99.00"),
            is_active=True, bonus_cp=50,
        )
        today = date.today()
        self.subscription = MemberSubscription.objects.create(
            gym=self.gym, member=self.member1, plan=self.plan,
            plan_name="Monthly", price=Decimal("99.00"),
            start_date=today - timedelta(days=5), end_date=today + timedelta(days=25),
            is_cancelled=False, bonus_cp=50,
        )

        # Razorpay settings
        self.razorpay_settings = {
            "RAZORPAY_KEY_ID": "rzp_test_1234567890",
            "RAZORPAY_KEY_SECRET": "test_secret_abcdef",
            "RAZORPAY_WEBHOOK_SECRET": "webhook_secret_12345",
        }

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    # --- create-order ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    @patch("payments.online_views.create_razorpay_order")
    def test_create_dues_order_server_side_amount(self, mock_create):
        """Server computes exact balance_due; ignores tampered client amount."""
        mock_create.return_value = {"id": "order_abc123", "amount": 9900}
        self.authenticate(self.user1)

        res = self.client.post(
            "/api/payments/online/create-order/",
            {
                "member_id": self.member1.id,
                "purpose": "dues",
                "subscription_id": self.subscription.id,
                "amount": 999999,  # tampered — must be ignored
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Called with exact balance due (99.00 since no payments yet)
        args, kwargs = mock_create.call_args
        self.assertEqual(args[0], Decimal("99.00"))
        self.assertEqual(res.data["amount"], "99.00")
        self.assertEqual(res.data["key_id"], "rzp_test_1234567890")

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    @patch("payments.online_views.create_razorpay_order")
    def test_create_renewal_order_uses_plan_price(self, mock_create):
        """Renewal uses plan.price server-side."""
        mock_create.return_value = {"id": "order_xyz", "amount": 25000}
        self.authenticate(self.user1)

        new_plan = MembershipPlan.objects.create(
            gym=self.gym, name="Quarterly", duration_days=90, price=Decimal("250.00"),
            is_active=True, bonus_cp=150,
        )
        res = self.client.post(
            "/api/payments/online/create-order/",
            {
                "member_id": self.member1.id,
                "purpose": "renewal",
                "plan_id": new_plan.id,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["amount"], "250.00")
        self.assertEqual(res.data["currency"], "INR")

    def test_create_order_cross_user_isolation(self):
        """User1 cannot create order for User2's member profile -> 403."""
        self.authenticate(self.user1)
        res = self.client.post(
            "/api/payments/online/create-order/",
            {"member_id": self.member2.id, "purpose": "renewal", "plan_id": self.plan.id},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_create_order_requires_configured_razorpay(self):
        """Missing Razorpay keys -> clean validation error."""
        self.authenticate(self.user1)
        res = self.client.post(
            "/api/payments/online/create-order/",
            {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_order_invalid_purpose(self):
        self.authenticate(self.user1)
        res = self.client.post(
            "/api/payments/online/create-order/",
            {"member_id": self.member1.id, "purpose": "invalid"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # --- verify ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    def test_verify_creates_one_payment_and_receipt(self):
        """Valid HMAC creates exactly 1 Payment + 1 Receipt and awards CP bonus."""
        self.authenticate(self.user1)
        # Create order first
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_verify1", "amount": 9900}
            self.client.post(
                "/api/payments/online/create-order/",
                {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
                format="json",
            )
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_verify1")

        # Build valid signature
        import hmac, hashlib
        sig = hmac.new(
            b"test_secret_abcdef",
            f"order_verify1|pay_abc123".encode(),
            hashlib.sha256,
        ).hexdigest()

        res = self.client.post(
            "/api/payments/online/verify/",
            {
                "razorpay_order_id": "order_verify1",
                "razorpay_payment_id": "pay_abc123",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        order.refresh_from_db()
        self.assertEqual(order.status, "paid")
        self.assertEqual(order.razorpay_payment_id, "pay_abc123")
        self.assertIsNotNone(order.payment)

        payment = order.payment
        self.assertEqual(payment.method, "upi")
        self.assertEqual(payment.amount, Decimal("99.00"))

        # Exactly 1 receipt
        self.assertEqual(Receipt.objects.filter(payment=payment).count(), 1)
        self.assertIn("receipt", res.data)
        payment.member.refresh_from_db()
        self.assertEqual(res.data["cp_balance"], payment.member.cp_balance)

    def test_verify_cross_user_isolation(self):
        """User1 cannot verify User2's order -> 403."""
        self.authenticate(self.user2)
        # Create an order as user1 first
        self.authenticate(self.user1)
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_cross", "amount": 9900}
            self.client.post(
                "/api/payments/online/create-order/",
                {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
                format="json",
            )
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_cross")

        # User2 tries to verify
        import hmac, hashlib
        sig = hmac.new(
            b"test_secret_abcdef",
            f"order_cross|pay_xyz".encode(),
            hashlib.sha256,
        ).hexdigest()

        self.authenticate(self.user2)
        res = self.client.post(
            "/api/payments/online/verify/",
            {
                "razorpay_order_id": "order_cross",
                "razorpay_payment_id": "pay_xyz",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        order.refresh_from_db()
        self.assertEqual(order.status, "created")

    def test_verify_invalid_signature(self):
        """Bad HMAC -> 400 and order stays created."""
        self.authenticate(self.user1)
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_badsig", "amount": 9900}
            self.client.post(
                "/api/payments/online/create-order/",
                {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
                format="json",
            )
        res = self.client.post(
            "/api/payments/online/verify/",
            {
                "razorpay_order_id": "order_badsig",
                "razorpay_payment_id": "pay_badsig",
                "razorpay_signature": "invalid_signature",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        from payments.models import OnlinePaymentOrder
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_badsig")
        self.assertEqual(order.status, "created")

    # --- Idempotency ---

    @override_settings(RAZORPAY_KEY_ID="rzp_test_1234567890", RAZORPAY_KEY_SECRET="test_secret_abcdef")
    def test_verify_twice_creates_one_payment(self):
        """Calling /verify/ twice creates only 1 Payment and 1 Receipt."""
        self.authenticate(self.user1)
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_idem", "amount": 9900}
            self.client.post(
                "/api/payments/online/create-order/",
                {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
                format="json",
            )
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_idem")

        import hmac, hashlib
        sig = hmac.new(
            b"test_secret_abcdef",
            f"order_idem|pay_idem".encode(),
            hashlib.sha256,
        ).hexdigest()

        res1 = self.client.post(
            "/api/payments/online/verify/",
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
            "/api/payments/online/verify/",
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

    # --- webhook ---

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_1234567890",
        RAZORPAY_KEY_SECRET="test_secret_abcdef",
        RAZORPAY_WEBHOOK_SECRET="webhook_secret_12345",
    )
    def test_webhook_payment_captured_settles_idempotently(self):
        """Webhook payment.captured settles order without creating duplicate Payment."""
        self.authenticate(self.user1)
        with patch("payments.online_views.create_razorpay_order") as mock_create:
            mock_create.return_value = {"id": "order_webhook", "amount": 9900}
            self.client.post(
                "/api/payments/online/create-order/",
                {"member_id": self.member1.id, "purpose": "dues", "subscription_id": self.subscription.id},
                format="json",
            )
        order = OnlinePaymentOrder.objects.get(razorpay_order_id="order_webhook")

        import hmac, hashlib
        raw_payload = json.dumps({
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "order_id": "order_webhook",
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
        self.assertEqual(order.razorpay_payment_id, "pay_wh123")
        self.assertEqual(Payment.objects.filter(reference="pay_wh123").count(), 1)
        self.assertEqual(Receipt.objects.count(), 1)

    # --- options ---

    def test_options_returns_dues_and_plans(self):
        self.authenticate(self.user1)
        res = self.client.get("/api/payments/online/options/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertIn("gyms", data)
        gym_data = data["gyms"][0]
        self.assertEqual(gym_data["member_id"], self.member1.id)
        # member1 has 99.00 dues with no payments
        self.assertEqual(len(gym_data["dues"]), 1)
        self.assertEqual(gym_data["dues"][0]["balance_due"], "99.00")
        # renewal plans available
        self.assertGreaterEqual(len(gym_data["renewal_plans"]), 1)

    def test_options_disabled_when_no_keys(self):
        self.authenticate(self.user1)
        res = self.client.get("/api/payments/online/options/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.json()["online_payments_enabled"])








