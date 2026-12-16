from django.urls import path, include
from rest_framework.routers import SimpleRouter

from .views import OrganizationSportViewSet, SportViewSet

router = SimpleRouter()
router.register(r"sports", SportViewSet, basename="sport")

urlpatterns = [
    path("", include(router.urls)),
    path("organizations/<int:org_id>/sports/", OrganizationSportViewSet.as_view({"get": "list", "post": "create"}), name="organization-sport-list"),
    path("organizations/<int:org_id>/sports/<int:pk>/", OrganizationSportViewSet.as_view({"get": "retrieve", "delete": "destroy"}), name="organization-sport-detail"),
]