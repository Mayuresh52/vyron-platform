from rest_framework.test import APIClient

from django.test import TestCase

from memberships.models import MembershipPlan
from reports.tests import make_gym, make_user

URL = "/api/plans/"


class PlanPriceTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym A")
        self.owner = make_user("owner-a@example.com", self.gym, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner)

    def body(self, **extra):
        data = {"name": "Monthly", "duration_days": 30, "price": "1000.00"}
        data.update(extra)
        return data

    def test_a_normal_price_is_accepted(self):
        resp = self.client.post(URL, self.body(), format="json")
        self.assertEqual(resp.status_code, 201)

    def test_zero_price_is_refused(self):
        resp = self.client.post(URL, self.body(price="0"), format="json")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("price", resp.json())

    def test_negative_price_is_refused(self):
        resp = self.client.post(URL, self.body(price="-5"), format="json")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("price", resp.json())

    def test_zero_days_is_still_refused(self):
        resp = self.client.post(URL, self.body(duration_days=0), format="json")
        self.assertEqual(resp.status_code, 400)

    def test_editing_a_plan_to_zero_is_refused(self):
        plan = MembershipPlan.objects.create(
            gym=self.gym, name="Quarterly", duration_days=90, price="2700.00"
        )
        resp = self.client.patch(f"{URL}{plan.id}/", {"price": "0"}, format="json")
        self.assertEqual(resp.status_code, 400)
        plan.refresh_from_db()
        self.assertEqual(str(plan.price), "2700.00")

    def test_an_old_free_plan_can_still_be_deactivated(self):
        old = MembershipPlan.objects.create(
            gym=self.gym, name="sdad", duration_days=1, price="0.00"
        )
        resp = self.client.patch(f"{URL}{old.id}/", {"is_active": False}, format="json")
        self.assertEqual(resp.status_code, 200)
        old.refresh_from_db()
        self.assertFalse(old.is_active)