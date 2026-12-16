from datetime import timedelta
from decimal import Decimal
from attendance.models import Attendance
from memberships.models import MemberSubscription, MembershipPlan
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from gyms.models import Gym, GymMembership, GymSettings
from gyms.timeutils import gym_today
from members.models import Member
from payments.models import Payment

PASSWORD = "Str0ng!Pass#2026"
URL = "/api/reports/revenue/"


def make_user(email, gym, role):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=email)
    GymMembership.objects.create(user=user, gym=gym, role=role)
    return user


def make_gym(name):
    gym = Gym.objects.create(name=name)
    GymSettings.objects.create(gym=gym)
    return gym


class RevenueReportTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.member_a = Member.objects.create(
            gym=self.gym_a, full_name="Rahul", phone="9876543210"
        )
        self.member_b = Member.objects.create(
            gym=self.gym_b, full_name="Bmember", phone="9000000001"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return self.today + timedelta(days=offset)

    def pay(self, amount, method="cash", offset=0, void=False, gym=None, member=None):
        gym = gym or self.gym_a
        return Payment.objects.create(
            gym=gym,
            member=member or (self.member_a if gym == self.gym_a else self.member_b),
            amount=amount,
            method=method,
            paid_on=self.day(offset),
            is_void=void,
        )

    def get(self, **params):
        return self.client.get(URL, params)

    def test_totals_exclude_void_payments(self):
        self.pay("1000.00")
        self.pay("500.00", method="upi")
        self.pay("9999.00", void=True)
        body = self.get(
            date_from=self.day(0).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        self.assertEqual(Decimal(body["total"]), Decimal("1500.00"))
        self.assertEqual(body["count"], 2)

    def test_by_method(self):
        self.pay("1000.00", method="cash")
        self.pay("200.00", method="cash")
        self.pay("500.00", method="upi")
        body = self.get(
            date_from=self.day(0).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        totals = {r["method"]: Decimal(r["total"]) for r in body["by_method"]}
        self.assertEqual(totals, {"cash": Decimal("1200.00"), "upi": Decimal("500.00")})

    def test_group_by_day(self):
        self.pay("100.00", offset=-1)
        self.pay("200.00", offset=-1)
        self.pay("300.00", offset=0)
        body = self.get(
            date_from=self.day(-1).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        periods = {r["period"]: Decimal(r["total"]) for r in body["by_period"]}
        self.assertEqual(
            periods,
            {
                self.day(-1).isoformat(): Decimal("300.00"),
                self.day(0).isoformat(): Decimal("300.00"),
            },
        )

    def test_group_by_month_and_week_start_on_first_day(self):
        self.pay("100.00")
        params = dict(date_from=self.day(0).isoformat(), date_to=self.day(0).isoformat())
        month = self.get(group="month", **params).json()["by_period"]
        self.assertEqual(month[0]["period"], self.today.replace(day=1).isoformat())
        week = self.get(group="week", **params).json()["by_period"]
        monday = self.today - timedelta(days=self.today.weekday())
        self.assertEqual(week[0]["period"], monday.isoformat())

    def test_date_filter_is_inclusive(self):
        self.pay("100.00", offset=-10)
        self.pay("200.00", offset=-5)
        self.pay("300.00", offset=0)
        body = self.get(
            date_from=self.day(-5).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        self.assertEqual(Decimal(body["total"]), Decimal("500.00"))

    def test_default_range_is_this_month_to_today(self):
        body = self.get().json()
        self.assertEqual(body["date_from"], self.today.replace(day=1).isoformat())
        self.assertEqual(body["date_to"], self.today.isoformat())
        self.assertEqual(Decimal(body["total"]), Decimal("0"))
        self.assertEqual(body["by_period"], [])

    def test_bad_parameters_are_400(self):
        self.assertEqual(self.get(date_from="yesterday").status_code, 400)
        self.assertEqual(self.get(group="year").status_code, 400)
        self.assertEqual(
            self.get(
                date_from=self.day(0).isoformat(), date_to=self.day(-1).isoformat()
            ).status_code,
            400,
        )
        self.assertEqual(
            self.get(date_from="2000-01-01", date_to="2026-01-01").status_code, 400
        )

    def test_other_gyms_money_is_never_counted(self):
        self.pay("100.00")
        self.pay("7777.00", gym=self.gym_b)
        body = self.get(
            date_from=self.day(0).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        self.assertEqual(Decimal(body["total"]), Decimal("100.00"))
        self.client.force_login(self.owner_b)
        body = self.get(
            date_from=self.day(0).isoformat(), date_to=self.day(0).isoformat()
        ).json()
        self.assertEqual(Decimal(body["total"]), Decimal("7777.00"))

    def test_only_owner_can_see_revenue(self):
        for role in ("receptionist", "trainer"):
            user = make_user(f"{role}@example.com", self.gym_a, role)
            self.client.force_login(user)
            self.assertEqual(self.get().status_code, 403, role)

    def test_anonymous_is_rejected(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_report_is_read_only(self):
        self.assertEqual(self.client.post(URL, {}, format="json").status_code, 405)
class AttendanceAndRenewalReportTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.m1 = Member.objects.create(gym=self.gym_a, full_name="One", phone="9876543210")
        self.m2 = Member.objects.create(gym=self.gym_a, full_name="Two", phone="9876543211")
        self.mb = Member.objects.create(gym=self.gym_b, full_name="B", phone="9000000001")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def day(self, offset):
        return self.today + timedelta(days=offset)

    def visit(self, member, offset=0, gym=None):
        return Attendance.objects.create(
            gym=gym or self.gym_a, member=member, date=self.day(offset)
        )

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00", start_date=self.day(start), end_date=self.day(end),
            is_cancelled=cancelled,
        )

    # ---- attendance ----

    def test_attendance_counts_and_today(self):
        self.visit(self.m1, 0)
        self.visit(self.m2, 0)
        self.visit(self.m1, -1)
        body = self.client.get("/api/reports/attendance/").json()
        self.assertEqual(body["today_count"], 2)
        self.assertEqual(body["total"], 3)
        self.assertEqual({r["date"]: r["count"] for r in body["per_day"]},
                         {self.day(0).isoformat(): 2, self.day(-1).isoformat(): 1})
        self.assertEqual(sum(r["count"] for r in body["busiest_weekdays"]), 3)

    def test_absent_members(self):
        self.sub(self.m1, -5, 24)  # a plan is running, so the member counts
        self.visit(self.m1, -20)
        self.visit(self.m2, -1)
        body = self.client.get("/api/reports/attendance/").json()
        self.assertEqual([r["member"] for r in body["absent_members"]], [self.m1.id])
        self.m1.is_active = False
        self.m1.save()
        body = self.client.get("/api/reports/attendance/").json()
        self.assertEqual(body["absent_count"], 0)

    def test_never_visited_counts_as_absent(self):
        self.sub(self.m1, -5, 24)
        self.sub(self.m2, -5, 24)
        body = self.client.get("/api/reports/attendance/").json()
        self.assertEqual(body["absent_count"], 2)
        self.assertIsNone(body["absent_members"][0]["last_visit"])

    def test_attendance_isolation(self):
        self.visit(self.mb, 0, gym=self.gym_b)
        body = self.client.get("/api/reports/attendance/").json()
        self.assertEqual(body["today_count"], 0)
        self.assertEqual(body["total"], 0)

    def test_attendance_bad_params(self):
        self.assertEqual(self.client.get("/api/reports/attendance/", {"absent_days": "x"}).status_code, 400)
        self.assertEqual(self.client.get("/api/reports/attendance/", {"date_from": "bad"}).status_code, 400)

    # ---- renewals ----

    def test_ending_soon_and_recently_expired(self):
        self.sub(self.m1, -25, 3)    # ends in 3 days
        self.sub(self.m2, -40, -5)   # ended 5 days ago
        body = self.client.get("/api/reports/renewals/").json()
        self.assertEqual([r["member"] for r in body["ending_soon"]], [self.m1.id])
        self.assertEqual(body["ending_soon"][0]["days_left"], 3)
        self.assertEqual([r["member"] for r in body["recently_expired"]], [self.m2.id])

    def test_member_with_later_subscription_is_not_listed(self):
        self.sub(self.m1, -25, 3)
        self.sub(self.m1, 4, 33)     # already renewed
        body = self.client.get("/api/reports/renewals/").json()
        self.assertEqual(body["ending_soon"], [])

    def test_cancelled_and_far_away_subscriptions_are_ignored(self):
        self.sub(self.m1, -25, 3, cancelled=True)
        self.sub(self.m2, 0, 29)
        body = self.client.get("/api/reports/renewals/").json()
        self.assertEqual(body["ending_soon"], [])
        self.assertEqual(body["recently_expired"], [])

    def test_inactive_member_is_not_listed(self):
        self.sub(self.m1, -25, 3)
        self.m1.is_active = False
        self.m1.save()
        self.assertEqual(self.client.get("/api/reports/renewals/").json()["ending_soon"], [])

    def test_renewals_isolation(self):
        self.sub(self.mb, -25, 3)
        body = self.client.get("/api/reports/renewals/").json()
        self.assertEqual(body["ending_soon"], [])

    def test_renewal_bad_params(self):
        self.assertEqual(self.client.get("/api/reports/renewals/", {"within_days": "0"}).status_code, 400)

    # ---- roles ----

    def test_roles(self):
        for url in ("/api/reports/attendance/", "/api/reports/renewals/"):
            rec = make_user(f"rec{url.count('a')}@example.com", self.gym_a, "receptionist")
            self.client.force_login(rec)
            self.assertEqual(self.client.get(url).status_code, 200, url)
            self.client.force_login(make_user(f"tr{url.count('a')}@example.com", self.gym_a, "trainer"))
            self.assertEqual(self.client.get(url).status_code, 403, url)
            self.assertIn(APIClient().get(url).status_code, (401, 403))        
class MemberStatsTests(TestCase):
    URL = "/api/reports/members/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None, **kwargs):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}", **kwargs
        )

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00",
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
            is_cancelled=cancelled,
        )

    def test_groups_add_up(self):
        running = self.member(1)
        self.sub(running, -5, 24)
        future = self.member(2)
        self.sub(future, 3, 32)
        old = self.member(3)
        self.sub(old, -60, -31)
        self.member(4)  # never subscribed
        cancelled = self.member(5)
        self.sub(cancelled, -5, 24, cancelled=True)  # counts as expired
        self.member(6, is_active=False)

        body = self.client.get(self.URL).json()
        self.assertEqual(body["total"], 6)
        self.assertEqual(body["deactivated"], 1)
        self.assertEqual(body["active_members"], 5)
        self.assertEqual(body["with_active_subscription"], 1)
        self.assertEqual(body["upcoming_only"], 1)
        self.assertEqual(body["expired"], 2)
        self.assertEqual(body["never_subscribed"], 1)
        self.assertEqual(
            body["with_active_subscription"] + body["upcoming_only"]
            + body["expired"] + body["never_subscribed"],
            body["active_members"],
        )

    def test_end_date_is_inclusive(self):
        m = self.member(1)
        self.sub(m, -29, 0)  # ends today, still active
        self.assertEqual(self.client.get(self.URL).json()["with_active_subscription"], 1)

    def test_new_this_month(self):
        new = self.member(1)
        old = self.member(2)
        Member.objects.filter(pk=old.pk).update(created_at="2020-01-01T00:00:00Z")
        body = self.client.get(self.URL).json()
        self.assertEqual(body["new_this_month"], 1)
        self.assertEqual(body["total"], 2)

    def test_other_gyms_are_never_counted(self):
        self.member(1)
        other = self.member(2, gym=self.gym_b)
        self.sub(other, -5, 24)
        body = self.client.get(self.URL).json()
        self.assertEqual(body["total"], 1)
        self.assertEqual(body["with_active_subscription"], 0)

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403)) 
class MemberListTests(TestCase):
    URL = "/api/reports/member-list/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None, **kwargs):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}", **kwargs
        )

    def sub(self, member, start, end, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00",
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
            is_cancelled=cancelled,
        )

    def ids(self, group, **params):
        response = self.client.get(self.URL, {"group": group, **params})
        self.assertEqual(response.status_code, 200)
        return {r["member"] for r in response.json()["results"]}

    def test_expiring_range_uses_latest_plan(self):
        m1, m2, m3, m4, m5 = (self.member(n) for n in range(1, 6))
        self.sub(m1, -26, 4)               # in range
        self.sub(m2, -29, 1)               # too soon
        self.sub(m3, -21, 9)               # too far
        self.sub(m4, -26, 4, cancelled=True)
        self.sub(m5, -26, 4)
        self.sub(m5, 5, 34)                # already renewed
        self.assertEqual(self.ids("expiring"), {m1.id})
        self.assertEqual(self.ids("expiring", min_days=0, max_days=2), {m2.id})

    def test_active_and_expired_groups(self):
        running, old, never = self.member(1), self.member(2), self.member(3)
        self.sub(running, -5, 24)
        self.sub(old, -60, -31)
        self.assertEqual(self.ids("active"), {running.id})
        self.assertEqual(self.ids("expired"), {old.id})

    def test_new_this_month(self):
        new, old = self.member(1), self.member(2)
        Member.objects.filter(pk=old.pk).update(created_at="2020-01-01T00:00:00Z")
        self.assertEqual(self.ids("new"), {new.id})

    def test_checkins_today(self):
        a, b = self.member(1), self.member(2)
        Attendance.objects.create(gym=self.gym_a, member=a, date=self.today)
        Attendance.objects.create(gym=self.gym_a, member=b, date=self.today - timedelta(days=1))
        self.assertEqual(self.ids("checkins"), {a.id})

    def test_row_details(self):
        m = self.member(1)
        self.sub(m, -26, 4)
        Attendance.objects.create(gym=self.gym_a, member=m, date=self.today - timedelta(days=2))
        row = self.client.get(self.URL, {"group": "expiring"}).json()["results"][0]
        self.assertEqual(row["phone"], m.phone)
        self.assertEqual(row["plan_name"], "Monthly")
        self.assertEqual(row["days_left"], 4)
        self.assertEqual(row["last_visit"], (self.today - timedelta(days=2)).isoformat())

    def test_other_gyms_are_never_listed(self):
        other = self.member(1, gym=self.gym_b)
        self.sub(other, -26, 4)
        for group in ("active", "expiring", "new"):
            self.assertEqual(self.ids(group), set(), group)

    def test_bad_group_and_roles(self):
        self.assertEqual(self.client.get(self.URL, {"group": "x"}).status_code, 400)
        self.assertEqual(self.client.get(self.URL).status_code, 400)
        self.assertEqual(self.client.get(self.URL, {"group": "expiring", "min_days": "9", "max_days": "2"}).status_code, 400)
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL, {"group": "active"}).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL, {"group": "active"}).status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))
class PlanDetailTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.other_plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Yearly", duration_days=365, price="12000.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def url(self, plan=None):
        return f"/api/reports/plans/{(plan or self.plan).id}/"

    def member(self, n, **kwargs):
        return Member.objects.create(
            gym=self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}", **kwargs
        )

    def sub(self, member, start, end, plan=None, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=plan or self.plan,
            plan_name=(plan or self.plan).name, price="1500.00",
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
            is_cancelled=cancelled,
        )

    def ids(self, rows):
        return {r["member"] for r in rows}

    def test_current_and_previous_groups(self):
        m1, m2, m3, m4, m5, m6 = (self.member(n) for n in range(1, 7))
        self.sub(m1, -5, 24)                    # running
        self.sub(m2, 3, 32)                     # upcoming
        self.sub(m3, -60, -31)                  # expired
        self.sub(m4, -5, 24, cancelled=True)    # cancelled
        self.sub(m5, -60, -31)                  # expired once...
        self.sub(m5, -5, 24)                    # ...and running again
        self.sub(m6, -5, 24, plan=self.other_plan)  # other plan only
        body = self.client.get(self.url()).json()
        self.assertEqual(self.ids(body["current"]), {m1.id, m2.id, m5.id})
        self.assertEqual(self.ids(body["previous"]), {m3.id, m4.id})
        self.assertEqual(
            body["counts"], {"current": 3, "previous": 2, "total_purchases": 6}
        )
        row = next(r for r in body["current"] if r["member"] == m5.id)
        self.assertEqual(row["purchases"], 2)
        self.assertEqual(row["status"], "active")

    def test_details_and_row_fields(self):
        m = self.member(1)
        self.sub(m, -5, 24)
        body = self.client.get(self.url()).json()
        self.assertEqual(body["plan"]["name"], "Monthly")
        self.assertEqual(body["plan"]["duration_days"], 30)
        row = body["current"][0]
        self.assertEqual(row["phone"], m.phone)
        self.assertEqual(row["days_left"], 24)
        self.assertTrue(row["member_is_active"])

    def test_deactivated_member_is_still_listed(self):
        m = self.member(1, is_active=False)
        self.sub(m, -60, -31)
        row = self.client.get(self.url()).json()["previous"][0]
        self.assertFalse(row["member_is_active"])

    def test_inactive_plan_still_has_a_page(self):
        self.plan.is_active = False
        self.plan.save()
        self.assertEqual(self.client.get(self.url()).status_code, 200)

    def test_other_gyms_plan_and_unknown_plan_are_404(self):
        plan_b = MembershipPlan.objects.create(
            gym=self.gym_b, name="B plan", duration_days=30, price="1.00"
        )
        self.assertEqual(self.client.get(self.url(plan_b)).status_code, 404)
        self.assertEqual(self.client.get("/api/reports/plans/999999/").status_code, 404)

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.url()).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.url()).status_code, 403)
        self.assertIn(APIClient().get(self.url()).status_code, (401, 403))   
class DuesTests(TestCase):
    URL = "/api/reports/dues/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}"
        )

    def sub(self, member, price="1500.00", start=-5, end=24, cancelled=False):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price=price, is_cancelled=cancelled,
            start_date=self.today + timedelta(days=start),
            end_date=self.today + timedelta(days=end),
        )

    def pay(self, member, amount, sub=None, void=False, offset=0):
        return Payment.objects.create(
            gym=member.gym, member=member, subscription=sub, amount=amount,
            method="cash", paid_on=self.today + timedelta(days=offset), is_void=void,
        )

    def body(self):
        return self.client.get(self.URL).json()

    def test_partial_payment_leaves_a_due(self):
        m = self.member(1)
        s = self.sub(m)
        self.pay(m, "500.00", sub=s)
        body = self.body()
        self.assertEqual(body["count"], 1)
        row = body["results"][0]
        self.assertEqual(Decimal(row["due"]), Decimal("1000.00"))
        self.assertEqual(Decimal(row["paid"]), Decimal("500.00"))
        self.assertEqual(Decimal(row["price"]), Decimal("1500.00"))
        self.assertEqual(row["subscription"], s.id)
        self.assertEqual(Decimal(body["total_due"]), Decimal("1000.00"))

    def test_full_payment_clears_the_due(self):
        m = self.member(1)
        s = self.sub(m)
        self.pay(m, "1000.00", sub=s)
        self.pay(m, "500.00", sub=s)
        self.assertEqual(self.body()["count"], 0)

    def test_unpaid_plan_is_fully_due(self):
        self.sub(self.member(1))
        self.assertEqual(Decimal(self.body()["total_due"]), Decimal("1500.00"))

    def test_void_payment_does_not_count(self):
        m = self.member(1)
        s = self.sub(m)
        self.pay(m, "1500.00", sub=s, void=True)
        self.assertEqual(Decimal(self.body()["total_due"]), Decimal("1500.00"))

    def test_unlinked_payment_does_not_reduce_a_due(self):
        m = self.member(1)
        self.sub(m)
        self.pay(m, "1500.00", sub=None)
        self.assertEqual(Decimal(self.body()["total_due"]), Decimal("1500.00"))

    def test_cancelled_plan_is_not_a_due(self):
        self.sub(self.member(1), cancelled=True)
        self.assertEqual(self.body()["count"], 0)

    def test_several_plans_add_up_per_member(self):
        m = self.member(1)
        self.sub(m, price="1000.00", start=-60, end=-31)
        self.sub(m, price="1500.00")
        body = self.body()
        self.assertEqual(body["count"], 1)
        self.assertEqual(Decimal(body["results"][0]["due"]), Decimal("2500.00"))
        self.assertEqual(body["results"][0]["plans"], 2)

    def test_biggest_due_comes_first(self):
        small, big = self.member(1), self.member(2)
        self.sub(small, price="200.00")
        self.sub(big, price="900.00")
        self.assertEqual(
            [r["member"] for r in self.body()["results"]], [big.id, small.id]
        )

    def test_collected_today_excludes_void_old_and_other_gyms(self):
        m = self.member(1)
        other = self.member(2, gym=self.gym_b)
        self.pay(m, "300.00")
        self.pay(m, "999.00", void=True)
        self.pay(m, "50.00", offset=-1)
        self.pay(other, "700.00")
        self.assertEqual(Decimal(self.body()["collected_today"]), Decimal("300.00"))

    def test_other_gyms_dues_are_never_listed(self):
        self.sub(self.member(1, gym=self.gym_b))
        self.assertEqual(self.body()["count"], 0)

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))


class RecentPaymentsTests(TestCase):
    URL = "/api/reports/recent-payments/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def test_lists_own_payments_newest_first_with_names(self):
        m = Member.objects.create(gym=self.gym_a, full_name="Rahul", phone="9876543210")
        other = Member.objects.create(gym=self.gym_b, full_name="B", phone="9000000001")
        old = Payment.objects.create(
            gym=self.gym_a, member=m, amount="100.00", method="cash",
            paid_on=self.today - timedelta(days=2),
        )
        new = Payment.objects.create(
            gym=self.gym_a, member=m, amount="200.00", method="upi", paid_on=self.today
        )
        Payment.objects.create(
            gym=self.gym_b, member=other, amount="999.00", method="cash", paid_on=self.today
        )
        rows = self.client.get(self.URL).json()["results"]
        self.assertEqual([r["id"] for r in rows], [new.id, old.id])
        self.assertEqual(rows[0]["full_name"], "Rahul")

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))        
class AlertsTests(TestCase):
    URL = "/api/reports/alerts/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.plan = MembershipPlan.objects.create(
            gym=self.gym_a, name="Monthly", duration_days=30, price="1500.00"
        )
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, n, gym=None):
        return Member.objects.create(
            gym=gym or self.gym_a, full_name=f"M{n}", phone=f"98765432{n:02d}"
        )

    def sub(self, member, end):
        return MemberSubscription.objects.create(
            gym=member.gym, member=member, plan=self.plan, plan_name="Monthly",
            price="1500.00",
            start_date=self.today + timedelta(days=end - 29),
            end_date=self.today + timedelta(days=end),
        )

    def rows(self, kind=None):
        results = self.client.get(self.URL).json()["results"]
        return [r for r in results if kind is None or r["kind"] == kind]

    def test_expiring_window_is_three_to_five_days(self):
        for n, end in enumerate([2, 3, 5, 6], start=1):
            self.sub(self.member(n), end)
        names = sorted(r["full_name"] for r in self.rows("expiring"))
        self.assertEqual(names, ["M2", "M3"])

    def test_plan_that_ended_yesterday_is_expired_today(self):
        self.sub(self.member(1), -1)
        self.sub(self.member(2), -2)
        self.assertEqual([r["full_name"] for r in self.rows("expired")], ["M1"])

    def test_renewed_member_is_not_listed(self):
        m = self.member(1)
        self.sub(m, -1)
        self.sub(m, 29)
        self.assertEqual(self.rows("expired"), [])

    def test_todays_payments_skip_void_old_and_other_gyms(self):
        m = self.member(1)
        other = self.member(2, gym=self.gym_b)
        Payment.objects.create(gym=self.gym_a, member=m, amount="300.00", method="cash", paid_on=self.today)
        Payment.objects.create(gym=self.gym_a, member=m, amount="999.00", method="cash", paid_on=self.today, is_void=True)
        Payment.objects.create(gym=self.gym_a, member=m, amount="50.00", method="cash", paid_on=self.today - timedelta(days=1))
        Payment.objects.create(gym=other.gym, member=other, amount="700.00", method="cash", paid_on=self.today)
        amounts = [Decimal(r["amount"]) for r in self.rows("payment")]
        self.assertEqual(amounts, [Decimal("300.00")])

    def test_member_added_today_is_listed(self):
        self.member(1)
        self.assertEqual([r["full_name"] for r in self.rows("new_member")], ["M1"])

    def test_other_gyms_are_never_listed(self):
        self.sub(self.member(1, gym=self.gym_b), 4)
        self.assertEqual(self.client.get(self.URL).json()["count"], 0)

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))
class SearchTests(TestCase):
    URL = "/api/reports/search/"

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def find(self, q):
        return self.client.get(self.URL, {"q": q}).json()

    def test_finds_member_by_name_and_by_phone(self):
        Member.objects.create(gym=self.gym_a, full_name="Rahul Patil", phone="9876543210")
        self.assertEqual(self.find("rahul")["members"][0]["full_name"], "Rahul Patil")
        self.assertEqual(self.find("98765")["members"][0]["full_name"], "Rahul Patil")

    def test_finds_plan_by_name(self):
        MembershipPlan.objects.create(
            gym=self.gym_a, name="Yearly", duration_days=365, price="12000.00"
        )
        self.assertEqual(self.find("year")["plans"][0]["name"], "Yearly")

    def test_one_letter_returns_nothing(self):
        Member.objects.create(gym=self.gym_a, full_name="Rahul", phone="9876543210")
        body = self.find("r")
        self.assertEqual((body["members"], body["plans"]), ([], []))

    def test_other_gyms_data_is_never_found(self):
        Member.objects.create(gym=self.gym_b, full_name="Secret Person", phone="9000000001")
        MembershipPlan.objects.create(
            gym=self.gym_b, name="Secret Plan", duration_days=30, price="100.00"
        )
        body = self.find("secret")
        self.assertEqual((body["members"], body["plans"]), ([], []))

    def test_results_are_capped(self):
        for n in range(10):
            Member.objects.create(gym=self.gym_a, full_name=f"Amit {n}", phone=f"90000000{n:02d}")
        self.assertEqual(len(self.find("amit")["members"]), 6)

    def test_roles(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        self.assertEqual(self.client.get(self.URL, {"q": "ab"}).status_code, 200)
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        self.assertEqual(self.client.get(self.URL, {"q": "ab"}).status_code, 403)
        self.assertIn(APIClient().get(self.URL, {"q": "ab"}).status_code, (401, 403)) 
class RecentPaymentsReceiptTests(TestCase):
    def test_rows_carry_receipt_number_and_token(self):
        gym = make_gym("Gym A")
        owner = make_user("owner-a@example.com", gym, "owner")
        member = Member.objects.create(gym=gym, full_name="Rahul", phone="9876543210")
        Payment.objects.create(
            gym=gym, member=member, amount="100.00", method="cash", paid_on=gym_today(gym)
        )
        client = APIClient()
        client.force_login(owner)
        row = client.get("/api/reports/recent-payments/").json()["results"][0]
        self.assertEqual(row["receipt_number"], "RC-0001")
        self.assertTrue(row["receipt_token"])        
