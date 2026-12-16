from django.test import SimpleTestCase
from rest_framework import serializers

from .access import (
    PERMISSIONS, clean_role_permissions, effective_permissions, role_has,
)
from .models import Gym
from .profile import GymProfileSerializer


def gym_with(overrides=None):
    return Gym(name="Test Gym", role_permissions=overrides or {})


class RoleHasTests(SimpleTestCase):
    def test_defaults(self):
        gym = gym_with()
        self.assertTrue(role_has(gym, "receptionist", "collect_payments"))
        self.assertFalse(role_has(gym, "receptionist", "void_payments"))
        self.assertFalse(role_has(gym, "receptionist", "view_revenue"))
        self.assertTrue(role_has(gym, "trainer", "build_workouts"))
        self.assertFalse(role_has(gym, "trainer", "check_in"))

    def test_owner_always_has_everything(self):
        gym = gym_with({"owner": {"check_in": False}})
        for p in PERMISSIONS:
            self.assertTrue(role_has(gym, "owner", p["key"]))

    def test_override_can_grant_and_remove(self):
        gym = gym_with({"receptionist": {"void_payments": True, "check_in": False}})
        self.assertTrue(role_has(gym, "receptionist", "void_payments"))
        self.assertFalse(role_has(gym, "receptionist", "check_in"))
        self.assertTrue(role_has(gym, "receptionist", "add_members"))

    def test_effective_permissions_list(self):
        keys = effective_permissions(gym_with(), "trainer")
        self.assertEqual(keys, ["build_workouts"])


class CleanTests(SimpleTestCase):
    def test_keeps_only_differences(self):
        result = clean_role_permissions(
            {"receptionist": {"check_in": True, "void_payments": True}}
        )
        self.assertEqual(result, {"receptionist": {"void_payments": True}})

    def test_everything_default_gives_empty(self):
        self.assertEqual(clean_role_permissions({"trainer": {"build_workouts": True}}), {})

    def test_rejects_owner_unknown_and_non_bool(self):
        with self.assertRaises(ValueError):
            clean_role_permissions({"owner": {"check_in": False}})
        with self.assertRaises(ValueError):
            clean_role_permissions({"trainer": {"fly_plane": True}})
        with self.assertRaises(ValueError):
            clean_role_permissions({"trainer": {"check_in": "yes"}})
        with self.assertRaises(ValueError):
            clean_role_permissions(["not", "a", "dict"])

    def test_serializer_turns_error_into_validation_error(self):
        with self.assertRaises(serializers.ValidationError):
            GymProfileSerializer().validate_role_permissions({"owner": {}})
