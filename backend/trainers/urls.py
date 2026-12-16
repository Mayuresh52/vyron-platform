from rest_framework.routers import SimpleRouter

from .views import TrainerAssignmentViewSet

router = SimpleRouter()
router.register("trainer-assignments", TrainerAssignmentViewSet, basename="trainer-assignment")

urlpatterns = router.urls