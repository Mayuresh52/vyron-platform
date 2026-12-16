from django.test import TestCase

from .models import Gym, GymMembership
from .profile import GymProfileSerializer, GymProfileView
from django.test import TestCase

from .models import Gym, GymMembership
from .profile import GymProfileSerializer, GymProfileView  # <- use your real file name


SWITCHES = ("auto_wa_enabled", "auto_wa_expired", "auto_wa_test_mode")


class AutoWhatsappSwitchTests(TestCase):
    def setUp(self):
        self.gym = Gym.objects.create(name="WA Gym A")
        self.other = Gym.objects.create(name="WA Gym B")

    def save(self, gym, **data):
        serializer = GymProfileSerializer(gym, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        gym.refresh_from_db()

    def test_everything_is_off_and_in_test_mode_by_default(self):
        self.assertFalse(self.gym.auto_wa_enabled)
        self.assertFalse(self.gym.auto_wa_expired)
        self.assertTrue(self.gym.auto_wa_test_mode)

    def test_switches_are_part_of_the_gym_settings_data(self):
        data = GymProfileSerializer(self.gym).data
        for name in SWITCHES:
            self.assertIn(name, data)

    def test_owner_can_save_the_switches(self):
        self.save(
            self.gym,
            auto_wa_enabled=True,
            auto_wa_expired=True,
            auto_wa_test_mode=False,
        )
        self.assertTrue(self.gym.auto_wa_enabled)
        self.assertTrue(self.gym.auto_wa_expired)
        self.assertFalse(self.gym.auto_wa_test_mode)

    def test_saving_other_settings_does_not_change_the_switches(self):
        self.save(self.gym, auto_wa_enabled=True)
        self.save(self.gym, city="Solapur")
        self.assertTrue(self.gym.auto_wa_enabled)
        self.assertTrue(self.gym.auto_wa_test_mode)

    def test_switches_in_one_gym_do_not_affect_another_gym(self):
        self.save(self.gym, auto_wa_enabled=True, auto_wa_expired=True, auto_wa_test_mode=False)
        self.other.refresh_from_db()
        self.assertFalse(self.other.auto_wa_enabled)
        self.assertFalse(self.other.auto_wa_expired)
        self.assertTrue(self.other.auto_wa_test_mode)

    def test_only_the_owner_can_read_or_change_gym_settings(self):
        owner_only = (GymMembership.Role.OWNER,)
        self.assertEqual(GymProfileView.read_roles, owner_only)
        self.assertEqual(GymProfileView.write_roles, owner_only)