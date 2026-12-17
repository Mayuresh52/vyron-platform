import logging

from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.pagination import StandardPagination
from gyms.params import date_param
from gyms.tenancy import TenantModelViewSet
from loyalty.services import plan_bonus_credited

from .emails import send_receipt_email
from .models import Payment
from .receipts import ensure_receipt, receipt_url
from .serializers import PaymentSerializer

Role = GymMembership.Role

logger = logging.getLogger(__name__)



class PaymentViewSet(TenantModelViewSet):
    queryset = Payment.objects.select_related("member", "receipt")
    serializer_class = PaymentSerializer
    pagination_class = StandardPagination
    read_perm = "view_payments"
    write_perm = "collect_payments"
    perm_by_action = {"void": "void_payments"}
    # Recorded and voided, never edited or deleted.
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()  # already limited to request.gym
        params = self.request.query_params

        for param in ("member", "subscription"):
            value = params.get(param)
            if value and value.isdigit():
                queryset = queryset.filter(**{f"{param}_id": value})

        method = params.get("method")
        if method in Payment.Method.values:
            queryset = queryset.filter(method=method)

        # A wrong date filter fails loudly: ignoring it would show unfiltered
        # money figures.
        date_from = date_param(self.request, "date_from")
        date_to = date_param(self.request, "date_to")
        if date_from:
            queryset = queryset.filter(paid_on__gte=date_from)
        if date_to:
            queryset = queryset.filter(paid_on__lte=date_to)

        is_void = params.get("is_void")
        if is_void in ("true", "false"):
            queryset = queryset.filter(is_void=(is_void == "true"))
        return queryset

    def perform_create(self, serializer):
        subscription = serializer.validated_data.get("subscription")
        bonus_before = plan_bonus_credited(subscription) if subscription else 0

        payment = serializer.save(gym=self.request.gym, received_by=self.request.user)

        # Payment.save() credits the plan bonus when the dues reach zero.
        # If the credited amount went up, this payment is the one that did it.
        bonus_after = plan_bonus_credited(subscription) if subscription else 0
        payment.member.refresh_from_db(fields=["cp_balance"])
        self.loyalty_info = {
            "bonus_credited": bonus_after - bonus_before,
            "cp_balance": payment.member.cp_balance,
        }

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        response.data["loyalty"] = self.loyalty_info
        return response

    @action(detail=True, methods=["post"])
    def void(self, request, pk=None):
        payment = self.get_object()  # other gyms' payments are 404 here

        reason = str(request.data.get("reason", "")).strip()
        if not reason:
            raise ValidationError({"reason": "A reason is required to void a payment."})
        if len(reason) > 255:
            raise ValidationError({"reason": "Keep the reason under 255 characters."})
        if payment.is_void:
            return Response(
                {"detail": "This payment is already void."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment.is_void = True
        payment.void_reason = reason
        payment.voided_at = timezone.now()
        payment.voided_by = request.user
        payment.save(
            update_fields=["is_void", "void_reason", "voided_at", "voided_by"]
        )
        return Response(self.get_serializer(payment).data)

    @action(detail=True, methods=["get"])
    def receipt(self, request, pk=None):
        """Staff: get the receipt number and share link for one payment."""
        payment = self.get_object()  # other gyms' payments are 404 here
        receipt = ensure_receipt(payment)
        return Response(
            {
                "number": receipt.code,
                "token": receipt.token,
                "url": receipt_url(receipt),
            }
        )

    @action(detail=True, methods=["post"], url_path="email-receipt")
    def email_receipt(self, request, pk=None):
        """Staff: email (or re-send) this payment's receipt to the member."""
        payment = self.get_object()  # other gyms' payments are 404 here
        if payment.is_void:
            return Response(
                {"detail": "A void payment has no receipt to email."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        email = getattr(payment.member or payment.received_by, "email", "")
        if not email:
            return Response(
                {"detail": "This member has no email address."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        receipt = ensure_receipt(payment)
        try:
            send_receipt_email(receipt)
        except Exception:
            logger.exception("Could not email receipt %s", receipt.pk)
            return Response(
                {"detail": "The email could not be sent. Please try again in a minute."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        receipt.refresh_from_db()
        return Response({"emailed_to": email, "emailed_at": receipt.emailed_at}) 
