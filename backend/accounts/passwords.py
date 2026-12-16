import logging

from django.conf import settings
from django.contrib.auth import get_user_model, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

logger = logging.getLogger(__name__)
User = get_user_model()

# The same answer whether or not the email has an account, so nobody can use
# this form to find out who is registered.
REQUEST_ANSWER = (
    "If an account exists for that email, we have sent a link to reset the password. "
    "The link works once and expires in 1 hour."
)
INVALID_LINK = "This reset link is invalid or has expired. Please ask for a new one."


def send_reset_email(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?uid={uid}&token={token}"
    body = (
        f"Hello {user.full_name},\n\n"
        "We received a request to reset your password. Open this link to choose a new one:\n\n"
        f"{link}\n\n"
        "The link works once and expires in 1 hour.\n"
        "If you did not ask for this, you can ignore this email. Your password stays the same.\n"
    )
    try:
        send_mail("Reset your password", body, None, [user.email])
    except Exception:
        # Never reveal a failure to the browser; just record it for us.
        logger.exception("Could not send the password reset email")


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = None
        if email:
            user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            send_reset_email(user)
        return Response({"detail": REQUEST_ANSWER})


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        uid = str(request.data.get("uid", ""))
        token = str(request.data.get("token", ""))
        new_password = str(request.data.get("new_password", ""))

        try:
            user = User.objects.get(
                pk=urlsafe_base64_decode(uid).decode(), is_active=True
            )
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            user = None

        if user is None or not default_token_generator.check_token(user, token):
            return Response({"detail": INVALID_LINK}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_password, user)
        except ValidationError as err:
            return Response(
                {"detail": " ".join(err.messages)}, status=status.HTTP_400_BAD_REQUEST
            )

        # Changing the password also makes this link (and old sessions) useless.
        user.set_password(new_password)
        user.save(update_fields=["password"])
        return Response({"detail": "Your password has been changed. You can log in now."})


class ChangePasswordView(APIView):
    # Default rules apply: must be logged in, CSRF is checked.
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_change"

    def post(self, request):
        user = request.user
        current = str(request.data.get("current_password", ""))
        new = str(request.data.get("new_password", ""))

        if not user.check_password(current):
            return Response(
                {"detail": "Your current password is wrong."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if new == current:
            return Response(
                {"detail": "The new password must be different from the current one."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(new, user)
        except ValidationError as err:
            return Response(
                {"detail": " ".join(err.messages)}, status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new)
        user.save(update_fields=["password"])
        update_session_auth_hash(request, user)  # keeps this person logged in
        return Response({"detail": "Your password has been changed."})