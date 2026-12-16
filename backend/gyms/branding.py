from PIL import Image
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import GymMembership
from .tenancy import HasGymAccess

Role = GymMembership.Role

MAX_BYTES = 1024 * 1024  # 1 MB
FORMATS = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}


class GymLogoView(APIView):
    """Upload or remove the logo of the logged-in user's own gym."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)
    write_roles = (Role.OWNER, Role.RECEPTIONIST)
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("logo")
        if upload is None:
            raise ValidationError({"logo": "Choose an image file."})
        if upload.size > MAX_BYTES:
            raise ValidationError({"logo": "The image must be 1 MB or smaller."})
        try:
            image = Image.open(upload)
            image_format = image.format
            image.verify()
        except Exception:
            raise ValidationError({"logo": "That file is not a valid image."})
        if image_format not in FORMATS:
            raise ValidationError({"logo": "Use a PNG, JPG or WebP image."})
        upload.seek(0)

        gym = request.gym  # always the user's own gym, never from the request
        if gym.logo:
            gym.logo.delete(save=False)
        gym.logo.save(f"logo.{FORMATS[image_format]}", upload, save=False)
        gym.save(update_fields=["logo"])
        return Response({"logo_url": gym.logo.url})

    def delete(self, request):
        gym = request.gym
        if gym.logo:
            gym.logo.delete(save=False)
            gym.save(update_fields=["logo"])
        return Response({"logo_url": None})