from rest_framework.test import APIClient
from django.test import TestCase

from gyms.timeutils import gym_today
from reports.tests import make_gym, make_user

from .models import Member


def years_ago(day, years=28):
    # 28 is a multiple of 4, so 29 February stays a valid date.
    return day.replace(year=day.year - years)


class BirthdayFilterTests(TestCase):
    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner_a = make_user("owner-a@example.com", self.gym_a, "owner")
        self.owner_b = make_user("owner-b@example.com", self.gym_b, "owner")
        self.today = gym_today(self.gym_a)
        self.client = APIClient()
        self.client.force_login(self.owner_a)

    def member(self, gym, name, phone, dob, **extra):
        return Member.objects.create(
            gym=gym, full_name=name, phone=phone, date_of_birth=dob, **extra
        )

    def names(self, response):
        self.assertEqual(response.status_code, 200)
        return sorted(m["full_name"] for m in response.json()["results"])

    def test_only_todays_birthdays_are_listed(self):
        self.member(self.gym_a, "Today Person", "9000000001", years_ago(self.today))
        self.member(self.gym_a, "Other Day", "9000000002", years_ago(self.today).replace(day=1 if self.today.day != 1 else 2))
        Member.objects.create(gym=self.gym_a, full_name="No Dob", phone="9000000003")
        response = self.client.get("/api/members/?birthday=today&is_active=true")
        self.assertEqual(self.names(response), ["Today Person"])

    def test_without_the_filter_everyone_is_listed(self):
        self.member(self.gym_a, "Today Person", "9000000001", years_ago(self.today))
        Member.objects.create(gym=self.gym_a, full_name="No Dob", phone="9000000003")
        response = self.client.get("/api/members/?is_active=true")
        self.assertEqual(self.names(response), ["No Dob", "Today Person"])

    def test_counts_include_the_birthday_number(self):
        self.member(self.gym_a, "Today Person", "9000000001", years_ago(self.today))
        self.member(
            self.gym_a, "Gone", "9000000004", years_ago(self.today), is_active=False
        )
        body = self.client.get("/api/members/counts/").json()
        self.assertEqual(body["birthday"], 1)  # the deactivated member is not counted

    def test_other_gyms_birthdays_stay_hidden(self):
        self.member(self.gym_a, "A Person", "9000000001", years_ago(self.today))
        self.member(
            self.gym_b, "B Person", "9000000001", years_ago(gym_today(self.gym_b))
        )
        response = self.client.get("/api/members/?birthday=today&is_active=true")
        self.assertEqual(self.names(response), ["A Person"])
        self.assertEqual(self.client.get("/api/members/counts/").json()["birthday"], 1)

        self.client.force_login(self.owner_b)
        response = self.client.get("/api/members/?birthday=today&is_active=true")
        self.assertEqual(self.names(response), ["B Person"])