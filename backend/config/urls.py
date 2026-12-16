from django.contrib import admin
from django.urls import include, path
from django.conf import settings
from django.conf.urls.static import static
from payments.receipt_views import PublicReceiptView
from gyms.branding import GymLogoView
from gyms.profile import GymProfileView

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/auth/", include("gyms.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("memberships.urls")),
    path("api/", include("members.urls")),
    path("api/", include("payments.urls")),
    path("api/", include("attendance.urls")),
    path("api/", include("member_imports.urls")),
    path("api/", include("staff.urls")),
    path("api/", include("trainers.urls")),
    path("api/", include("workouts.urls")),
    path("api/", include("reports.urls")),
    path("api/", include("notifications.urls")),
    path("api/", include("scheduling.urls")),
    path("api/", include("loyalty.urls")),
    path("api/", include("organizations.urls")),
    path("api/", include("sports.urls")),
    path("api/gym/logo/", GymLogoView.as_view(), name="gym-logo"),
    path("api/gym/", GymProfileView.as_view(), name="gym-profile"),
    path("api/receipts/<str:token>/", PublicReceiptView.as_view(), name="public-receipt"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)