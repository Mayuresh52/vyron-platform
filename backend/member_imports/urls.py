from rest_framework.routers import DefaultRouter

from .views import MemberImportViewSet

router = DefaultRouter()
router.register("imports", MemberImportViewSet, basename="member-import")

urlpatterns = router.urls