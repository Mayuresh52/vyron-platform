from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from gyms.access import effective_permissions


def build_session_payload(user):
    """What the frontend needs to know about the logged-in user.

    The gym and role come from the user's ACTIVE membership on the server.
    The client never gets to say which gym it belongs to.
    """
    membership = (
        user.memberships.filter(is_active=True, gym__is_active=True)
        .select_related("gym")
        .first()
    )
    return {
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
        "gym": (
            {
                "id": membership.gym.id,
                "name": membership.gym.name,
                "code": membership.gym.code,
                "logo_url": membership.gym.logo.url if membership.gym.logo else None,
            }
            if membership
            else None
        ),
        "role": membership.role if membership else None,
        "permissions": (
            effective_permissions(membership.gym, membership.role) if membership else []
        ),
    }


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Call once before logging in so the browser holds a CSRF cookie."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({"detail": "CSRF cookie set.", "csrfToken": get_token(request)})
    def get(self, request):
        return Response({"detail": "CSRF cookie set.", "csrfToken": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        password = request.data.get("password", "")
        role = request.data.get("role")  # optional safety check, never a permission
        user = authenticate(request, username=email, password=password)

        if role is None:
            message = "Invalid email or password."
        else:
            message = "Wrong login ID, password or role."

        if user is None:
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

        payload = build_session_payload(user)
        if payload["gym"] is None:
            return Response(
                {"detail": "Your account is not active in any gym. Contact your gym owner."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if role is not None and payload["role"] != role:
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

        login(request, user)  # creates the server-side session
        return Response(payload)


class LogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    def get(self, request):
        payload = build_session_payload(request.user)
        if payload["gym"] is None:
            logout(request)
            return Response(
                {"detail": "No active gym membership."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(payload)
