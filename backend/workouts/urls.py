from rest_framework.routers import SimpleRouter

from .views import MemberWorkoutPlanViewSet, WorkoutPlanViewSet

router = SimpleRouter()
router.register("workout-plans", WorkoutPlanViewSet, basename="workout-plan")
router.register(
    "member-workout-plans", MemberWorkoutPlanViewSet, basename="member-workout-plan"
)

urlpatterns = router.urls