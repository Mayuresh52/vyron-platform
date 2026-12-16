from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import LocationViewSet, OrganizationView

router = SimpleRouter()
router.register(r"organizations/locations", LocationViewSet, basename="organization-location")

urlpatterns = [
    path("organizations/current/", OrganizationView.as_view(), name="organization-current"),
] + router.urls