from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Receipt
from .receipts import receipt_details


class PublicReceiptView(APIView):
    """Anyone holding the private link can read one receipt, and nothing else."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, token):
        receipt = get_object_or_404(
            Receipt.objects.select_related(
                "gym", "payment__member", "payment__subscription"
            ),
            token=token,
        )
        return Response(receipt_details(receipt))