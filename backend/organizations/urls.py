from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import LocationViewSet, OrganizationView, MyOrganizationsView

router = SimpleRouter()
router.register(r"organizations/locations", LocationViewSet, basename="organization-location")

urlpatterns = [
    path("organizations/current/", OrganizationView.as_view(), name="organization-current"),
    path("organizations/mine/", MyOrganizationsView.as_view(), name="organizations-mine"),
] + router.urls