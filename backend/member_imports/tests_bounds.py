from datetime import timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from gyms.timeutils import gym_today
from memberships.models import MembershipPlan

from .tests import URL, csv_file, line, make_gym, make_user


class ImportBoundsAndOverpayTests(TestCase):
    def setUp(self):
        self.gym = make_gym("Gym Bounds")
        self.owner = make_user("owner-bounds@example.com", self.gym, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym, name="Monthly", duration_days=30, price="1000.00"
        )
        self.today = gym_today(self.gym)
        self.client = APIClient()
        self.client.force_login(self.owner)

    def test_far_future_start_date_and_overpayment_are_rejected(self):
        body = self.client.post(
            URL,
            {
                "file": csv_file(
                    line(
                        full_name="Far Future",
                        phone="9876543210",
                        membership_plan="Monthly",
                        start_date="2222-01-22",
                    ),
                    line(
                        full_name="Over Payer",
                        phone="9876543211",
                        membership_plan="Monthly",
                        start_date=self.today.isoformat(),
                        amount_paid="5000",
                        payment_method="cash",
                    ),
                    line(
                        full_name="Valid Boundary",
                        phone="9876543212",
                        membership_plan="Monthly",
                        start_date=(self.today + timedelta(days=365)).isoformat(),
                        amount_paid="1000",
                        payment_method="upi",
                    ),
                )
            },
            format="multipart",
        ).json()

        self.assertEqual((body["valid_count"], body["invalid_count"]), (1, 2))
        rows = {r["row"]: r for r in body["rows"]}
        self.assertEqual(rows[2]["status"], "invalid")
        self.assertIn("365 days", rows[2]["errors"][0])

        self.assertEqual(rows[3]["status"], "invalid")
        self.assertIn("exceed the plan price", rows[3]["errors"][0])

        self.assertEqual(rows[4]["status"], "valid")