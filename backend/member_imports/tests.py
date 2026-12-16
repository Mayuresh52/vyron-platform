import io
from datetime import datetime, time, timedelta
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from openpyxl import Workbook
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from memberships.models import MemberSubscription, MembershipPlan
from payments.models import Payment

from .models import MemberImport
from .parsing import COLUMNS

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/imports/"
HEADER = ",".join(COLUMNS)


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


def line(**fields):
    """One CSV line in the template's column order."""
    return ",".join(str(fields.get(column, "")) for column in COLUMNS)


def csv_file(*lines, name="members.csv"):
    text = "\n".join([HEADER, *lines]) + "\n"
    return SimpleUploadedFile(name, text.encode("utf-8"), content_type="text/csv")


class BulkImportTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="B Special", duration_days=30, price="999.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return (self.today + timedelta(days=offset)).isoformat()

    def upload(self, file):
        return self.client.post(URL, {"file": file}, format="multipart")

    def confirm(self, import_id):
        return self.client.post(f"{URL}{import_id}/confirm/")

    def test_template_download(self):
        response = self.client.get(f"{URL}template/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("attachment", response["Content-Disposition"])
        first_line = response.content.decode().splitlines()[0]
        self.assertEqual(first_line, HEADER)

    def test_preview_classifies_rows_and_writes_nothing(self):
        Member.objects.create(gym=self.gym_a, full_name="Existing", phone="9876543211")
        response = self.upload(
            csv_file(
                line(full_name="Rahul Patil", phone="9876543210"),
                line(full_name="No Phone"),
                line(full_name="Amit", phone="9876543211"),
                line(full_name="Rahul Again", phone="98765 43210"),
                line(full_name="Bad Email", phone="9876543299", email="nope"),
            )
        )
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["status"], "previewed")
        self.assertEqual(
            (body["total_rows"], body["valid_count"], body["invalid_count"], body["duplicate_count"]),
            (5, 1, 2, 2),
        )
        rows = {r["row"]: r for r in body["rows"]}
        self.assertEqual(
            {n: r["status"] for n, r in rows.items()},
            {2: "valid", 3: "invalid", 4: "duplicate", 5: "duplicate", 6: "invalid"},
        )
        self.assertIn("phone", rows[3]["errors"][0])
        self.assertIn("Existing", rows[4]["errors"][0])
        self.assertIn("row 2", rows[5]["errors"][0])
        self.assertEqual(Member.objects.count(), 1)  # only the pre-existing member

    def test_confirm_creates_member_subscription_and_payment(self):
        start = self.day(-5)
        body = self.upload(
            csv_file(
                line(
                    full_name="Rahul Patil",
                    phone="9876543210",
                    membership_plan="monthly",
                    start_date=start,
                    end_date=self.day(24),
                    amount_paid="1500",
                    payment_method="UPI",
                )
            )
        ).json()
        response = self.confirm(body["id"])
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["status"], "completed")
        self.assertEqual((result["imported_count"], result["skipped_count"]), (1, 0))

        member = Member.objects.get()
        self.assertEqual((member.gym, member.created_by), (self.gym_a, self.owner_a))
        subscription = MemberSubscription.objects.get()
        self.assertEqual(subscription.plan_name, "Monthly")
        self.assertEqual(str(subscription.price), "1500.00")
        self.assertEqual(subscription.start_date.isoformat(), start)
        self.assertEqual(subscription.end_date.isoformat(), self.day(24))
        payment = Payment.objects.get()
        self.assertEqual(str(payment.amount), "1500.00")
        self.assertEqual(payment.method, "upi")
        self.assertEqual(payment.paid_on.isoformat(), start)  # a historical payment
        self.assertEqual(payment.subscription, subscription)
        self.assertEqual(payment.received_by, self.owner_a)

        record = MemberImport.objects.get()
        self.assertEqual(record.confirmed_by, self.owner_a)
        self.assertIsNotNone(record.confirmed_at)
        self.assertEqual(result["rows"][0]["status"], "imported")
        self.assertEqual(result["rows"][0]["member_id"], member.id)

    def test_membership_is_not_created_from_incomplete_information(self):
        body = self.upload(
            csv_file(
                line(full_name="Plan Only", phone="9000000001", membership_plan="Monthly"),
                line(full_name="Date Only", phone="9000000002", start_date=self.day(-3)),
            )
        ).json()
        self.assertEqual(body["valid_count"], 2)
        for row in body["rows"]:
            self.assertTrue(row["warnings"])
        self.confirm(body["id"])
        self.assertEqual(Member.objects.count(), 2)
        self.assertEqual(MemberSubscription.objects.count(), 0)

    def test_end_date_defaults_and_supplied_end_date_is_respected(self):
        body = self.upload(
            csv_file(
                line(full_name="Default End", phone="9000000001",
                     membership_plan="Monthly", start_date=self.day(-10)),
                line(full_name="Supplied End", phone="9000000002",
                     membership_plan="Monthly", start_date=self.day(-60), end_date=self.day(-1)),
            )
        ).json()
        self.confirm(body["id"])
        subs = {s.member.full_name: s for s in MemberSubscription.objects.select_related("member")}
        self.assertEqual(subs["Default End"].end_date.isoformat(), self.day(19))  # start + 29
        self.assertEqual(subs["Supplied End"].end_date.isoformat(), self.day(-1))

    def test_payment_rules(self):
        body = self.upload(
            csv_file(
                line(full_name="No Start", phone="9000000001",
                     amount_paid="500", payment_method="cash"),
                line(full_name="Bad Method", phone="9000000002",
                     start_date=self.day(-1), amount_paid="500", payment_method="cheque"),
                line(full_name="Future", phone="9000000003",
                     start_date=self.day(10), amount_paid="500", payment_method="cash"),
                line(full_name="Not A Number", phone="9000000004",
                     start_date=self.day(-1), amount_paid="abc", payment_method="cash"),
                line(full_name="Too Precise", phone="9000000005",
                     start_date=self.day(-1), amount_paid="12.345", payment_method="cash"),
                line(full_name="Zero", phone="9000000006", amount_paid="0"),
            )
        ).json()
        statuses = [row["status"] for row in body["rows"]]
        self.assertEqual(statuses, ["invalid", "invalid", "valid", "invalid", "invalid", "valid"])

        self.confirm(body["id"])
        self.assertEqual(Member.objects.count(), 2)
        payment = Payment.objects.get()  # only "Future" paid something
        self.assertEqual(payment.paid_on, self.today)  # never dated in the future
        self.assertIsNone(payment.subscription)

    def test_existing_members_are_never_overwritten(self):
        Member.objects.create(gym=self.gym_a, full_name="Original", phone="9876543210")
        body = self.upload(csv_file(line(full_name="Changed", phone="9876543210"))).json()
        self.assertEqual(body["duplicate_count"], 1)
        result = self.confirm(body["id"]).json()
        self.assertEqual(result["imported_count"], 0)
        self.assertEqual(Member.objects.count(), 1)
        self.assertEqual(Member.objects.get().full_name, "Original")

    def test_confirming_twice_is_refused(self):
        body = self.upload(csv_file(line(full_name="Rahul", phone="9876543210"))).json()
        self.assertEqual(self.confirm(body["id"]).status_code, 200)
        again = self.confirm(body["id"])
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "already_confirmed")
        self.assertEqual(Member.objects.count(), 1)

    def test_row_that_became_a_duplicate_after_preview_is_skipped(self):
        body = self.upload(csv_file(line(full_name="Rahul", phone="9876543210"))).json()
        Member.objects.create(gym=self.gym_a, full_name="Added Meanwhile", phone="9876543210")
        result = self.confirm(body["id"]).json()
        self.assertEqual((result["imported_count"], result["skipped_count"]), (0, 1))
        self.assertEqual(result["rows"][0]["status"], "skipped")
        self.assertEqual(Member.objects.count(), 1)

    def test_preview_expires_after_24_hours(self):
        body = self.upload(csv_file(line(full_name="Rahul", phone="9876543210"))).json()
        MemberImport.objects.update(created_at=timezone.now() - timedelta(hours=25))
        response = self.confirm(body["id"])
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "preview_expired")
        self.assertEqual(Member.objects.count(), 0)
        self.assertEqual(MemberImport.objects.get().status, "previewed")

    def test_other_gyms_imports_are_invisible_and_plans_are_scoped(self):
        theirs = MemberImport.objects.create(
            gym=self.gym_b, filename="b.csv", rows=[], created_by=self.owner_b
        )
        mine = self.upload(csv_file(line(full_name="A", phone="9000000001"))).json()["id"]
        listed = self.client.get(URL).json()["results"]
        self.assertEqual([item["id"] for item in listed], [mine])
        self.assertEqual(self.client.get(f"{URL}{theirs.id}/").status_code, 404)
        self.assertEqual(self.confirm(theirs.id).status_code, 404)
        theirs.refresh_from_db()
        self.assertEqual(theirs.status, "previewed")

        # Gym B's plan name must not match inside Gym A.
        body = self.upload(
            csv_file(line(full_name="X", phone="9000000002",
                          membership_plan="B Special", start_date=self.day(-1)))
        ).json()
        self.assertEqual(body["rows"][0]["status"], "invalid")
        self.assertIn("membership_plan", body["rows"][0]["errors"][0])

    def test_excel_file_with_numeric_phones_and_real_dates(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(COLUMNS)
        sheet.append([
            "Excel One", 9876543210, "", "", datetime(1998, 5, 14), "", "",
            "Monthly", datetime.combine(self.today - timedelta(days=5), time()), "", 1500, "cash",
        ])
        sheet.append(["Excel Two", 9876543211.0] + [""] * 10)
        buffer = io.BytesIO()
        workbook.save(buffer)
        file = SimpleUploadedFile(
            "members.xlsx",
            buffer.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        body = self.upload(file).json()
        self.assertEqual((body["valid_count"], body["invalid_count"]), (2, 0))
        first, second = body["rows"][0]["data"], body["rows"][1]["data"]
        self.assertEqual(first["phone"], "9876543210")
        self.assertEqual(second["phone"], "9876543211")
        self.assertEqual(first["date_of_birth"], "1998-05-14")
        self.assertEqual(first["start_date"], self.day(-5))
        self.assertEqual(first["method"], "cash")

    def test_bom_spaced_headers_indian_dates_gender_and_email(self):
        header = (
            "Full name,Phone,Email,Gender,Date of birth,Address,Emergency contact,"
            "Membership plan,Start date,End date,Amount paid,Payment method"
        )
        start = (self.today - timedelta(days=5)).strftime("%d-%m-%Y")
        good = f"Rahul Patil,9876543210,rahul@example.com,M,14-05-1998,,,Monthly,{start},,1500,Bank transfer"
        bad = ",".join(["Bad", "9876543299", "nope", "xyz"] + [""] * 8)
        text = "\ufeff" + header + "\n" + good + "\n" + bad + "\n"
        file = SimpleUploadedFile("m.csv", text.encode("utf-8"), content_type="text/csv")
        body = self.upload(file).json()
        good_row, bad_row = body["rows"]
        self.assertEqual(good_row["status"], "valid")
        self.assertEqual(good_row["data"]["gender"], "male")
        self.assertEqual(good_row["data"]["date_of_birth"], "1998-05-14")
        self.assertEqual(good_row["data"]["start_date"], self.day(-5))
        self.assertEqual(good_row["data"]["method"], "bank_transfer")
        self.assertEqual(bad_row["status"], "invalid")
        self.assertEqual(len(bad_row["errors"]), 2)  # email and gender

    def test_file_limits_and_bad_files(self):
        good_line = line(full_name="Rahul", phone="9876543210")

        def assert_rejected(file):
            response = self.upload(file)
            self.assertEqual(response.status_code, 400)
            self.assertIn("file", response.json())

        self.assertEqual(self.client.post(URL, {}, format="multipart").status_code, 400)
        assert_rejected(SimpleUploadedFile("members.txt", b"hello"))
        assert_rejected(SimpleUploadedFile("broken.xlsx", b"this is not a zip file"))
        assert_rejected(SimpleUploadedFile("nophone.csv", b"full_name,email\nRahul,a@b.com\n"))
        assert_rejected(csv_file())  # header only, no member rows
        with patch("member_imports.parsing.MAX_FILE_BYTES", 10):
            assert_rejected(csv_file(good_line))
        with patch("member_imports.parsing.MAX_ROWS", 2):
            assert_rejected(
                csv_file(
                    line(full_name="A", phone="9000000001"),
                    line(full_name="B", phone="9000000002"),
                    line(full_name="C", phone="9000000003"),
                )
            )
        self.assertEqual(MemberImport.objects.count(), 0)

        # Windows-1252 text (typical Excel CSV) is accepted.
        text = (HEADER + "\n" + line(full_name="José", phone="9876543210") + "\n")
        response = self.upload(SimpleUploadedFile("jose.csv", text.encode("cp1252")))
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["rows"][0]["data"]["full_name"], "José")

    def test_only_the_owner_can_import(self):
        receptionist = make_user("rec@example.com", self.gym_a, "receptionist")
        trainer = make_user("trainer@example.com", self.gym_a, "trainer")
        for user in (receptionist, trainer):
            self.client.force_login(user)
            file = csv_file(line(full_name="Rahul", phone="9876543210"))
            self.assertEqual(self.upload(file).status_code, 403)
            self.assertEqual(self.client.get(f"{URL}template/").status_code, 403)
            self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertIn(APIClient().get(URL).status_code, (401, 403))
        self.assertEqual(MemberImport.objects.count(), 0)

    def test_history_list_is_light_and_detail_has_rows(self):
        first = self.upload(csv_file(line(full_name="A", phone="9000000001"))).json()["id"]
        self.upload(csv_file(line(full_name="B", phone="9000000002")))
        results = self.client.get(URL).json()["results"]
        self.assertEqual(len(results), 2)
        self.assertNotIn("rows", results[0])
        self.assertEqual(results[0]["created_by_name"], "owner-a@example.com")
        detail = self.client.get(f"{URL}{first}/").json()
        self.assertEqual(len(detail["rows"]), 1)