import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from reports.tests import make_gym, make_user


def image_bytes(fmt="PNG"):
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), "green").save(buf, fmt)
    return buf.getvalue()


def upload(data, name="logo.png", content_type="image/png"):
    return {"logo": SimpleUploadedFile(name, data, content_type=content_type)}


class GymLogoTests(TestCase):
    URL = "/api/gym/logo/"

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._media = tempfile.mkdtemp()
        cls._override = override_settings(MEDIA_ROOT=cls._media)
        cls._override.enable()

    @classmethod
    def tearDownClass(cls):
        cls._override.disable()
        shutil.rmtree(cls._media, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        self.gym_a = make_gym("Gym A")
        self.gym_b = make_gym("Gym B")
        self.owner = make_user("owner-a@example.com", self.gym_a, "owner")
        self.client = APIClient()
        self.client.force_login(self.owner)

    def test_owner_can_upload_and_session_shows_it(self):
        response = self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.assertEqual(response.status_code, 200)
        url = response.json()["logo_url"]
        self.assertTrue(url.startswith("/api/media/gym_logos/"))
        self.assertTrue(url.endswith(".png"))
        me = self.client.get("/api/auth/me/").json()
        self.assertEqual(me["gym"]["logo_url"], url)

    def test_no_logo_means_null(self):
        me = self.client.get("/api/auth/me/").json()
        self.assertIsNone(me["gym"]["logo_url"])

    def test_receptionist_can_upload(self):
        self.client.force_login(make_user("rec@example.com", self.gym_a, "receptionist"))
        response = self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.assertEqual(response.status_code, 200)

    def test_trainer_and_anonymous_are_refused(self):
        self.client.force_login(make_user("tr@example.com", self.gym_a, "trainer"))
        response = self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.assertEqual(response.status_code, 403)
        anon = APIClient().post(self.URL, upload(image_bytes()), format="multipart")
        self.assertIn(anon.status_code, (401, 403))

    def test_not_an_image_is_rejected(self):
        response = self.client.post(
            self.URL, upload(b"just some text"), format="multipart"
        )
        self.assertEqual(response.status_code, 400)

    def test_gif_is_rejected(self):
        response = self.client.post(
            self.URL, upload(image_bytes("GIF"), "logo.gif", "image/gif"), format="multipart"
        )
        self.assertEqual(response.status_code, 400)

    def test_too_big_is_rejected(self):
        response = self.client.post(
            self.URL, upload(b"x" * (1024 * 1024 + 1)), format="multipart"
        )
        self.assertEqual(response.status_code, 400)

    def test_replacing_keeps_one_logo(self):
        self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.client.post(self.URL, upload(image_bytes("JPEG"), "a.jpg", "image/jpeg"), format="multipart")
        self.gym_a.refresh_from_db()
        self.assertTrue(self.gym_a.logo.name.endswith(".jpg"))

    def test_delete_removes_the_logo(self):
        self.client.post(self.URL, upload(image_bytes()), format="multipart")
        response = self.client.delete(self.URL)
        self.assertEqual(response.status_code, 200)
        self.gym_a.refresh_from_db()
        self.assertFalse(self.gym_a.logo)

    def test_gym_a_cannot_touch_gym_b(self):
        self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.gym_b.refresh_from_db()
        self.assertFalse(self.gym_b.logo)
        self.client.delete(self.URL)
        other_owner = make_user("owner-b@example.com", self.gym_b, "owner")
        self.client.force_login(other_owner)
        self.client.post(self.URL, upload(image_bytes()), format="multipart")
        self.gym_a.refresh_from_db()
        self.assertFalse(self.gym_a.logo)