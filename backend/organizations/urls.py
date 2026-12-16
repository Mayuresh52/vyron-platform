from django.urls import path
from rest_framework.routers import SimpleRouter

from .discovery_views import PublicDiscoverDetailView, PublicDiscoverListView
from .views import (
    LocationViewSet,
    MyOrganizationsView,
    OrganizationProfileView,
    OrganizationView,
)

router = SimpleRouter()
router.register(r"organizations/locations", LocationViewSet, basename="organization-location")

urlpatterns = [
    path("organizations/current/", OrganizationView.as_view(), name="organization-current"),
    path("organizations/current/profile/", OrganizationProfileView.as_view(), name="organization-current-profile"),
    path("organizations/mine/", MyOrganizationsView.as_view(), name="organizations-mine"),
    path("discover/", PublicDiscoverListView.as_view(), name="public-discover-list"),
    path("discover/<slug:slug>/", PublicDiscoverDetailView.as_view(), name="public-discover-detail"),
] + router.urls