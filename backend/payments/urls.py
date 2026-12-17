from django.urls import path

from .online_views import (
    OnlinePaymentOptionsView,
    create_online_order,
    create_slot_order,
    razorpay_webhook,
    verify_online_payment,
    verify_slot_payment,
)
from .views import PaymentViewSet
from rest_framework.routers import DefaultRouter

router = DefaultRouter()
router.register("payments", PaymentViewSet, basename="payment")

urlpatterns = [
    path("payments/online/options/", OnlinePaymentOptionsView.as_view(), name="payment-online-options"),
    path("payments/online/create-order/", create_online_order, name="payment-online-create-order"),
    path("payments/online/verify/", verify_online_payment, name="payment-online-verify"),
    path("payments/online/webhook/", razorpay_webhook, name="payment-online-webhook"),
    path("payments/online/slot-order/", create_slot_order, name="payment-slot-create-order"),
    path("payments/online/slot-verify/", verify_slot_payment, name="payment-slot-verify"),
] + router.urls
