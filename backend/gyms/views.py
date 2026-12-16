from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .serializers import GymRegistrationSerializer


class GymRegistrationView(APIView):
    permission_classes = [AllowAny]  # public: nobody has an account yet
    authentication_classes = []  # no session or CSRF needed for sign-up
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register_gym"

    def post(self, request):
        serializer = GymRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = serializer.save()
        user, gym = result["user"], result["gym"]
        return Response(
            {
                "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
                "gym": {"id": gym.id, "name": gym.name, "code": gym.code},
            },
            status=status.HTTP_201_CREATED,
        )