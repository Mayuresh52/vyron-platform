from datetime import datetime

from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from gyms.models import Gym, GymMembership
from organizations.models import Organization

from .models import SessionSlot
from .serializers import SessionSlotSerializer


class SlotPermission(permissions.BasePermission):
    """
    Only authenticated users with gym access (owner, admin, trainer, receptionist, coach)
    may manage slots for their gym.
    """

    ALLOWED_ROLES = ("owner", "admin", "trainer", "receptionist", "coach")

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        gym = getattr(request, "gym", None)
        membership = getattr(request, "membership", None)

        if not gym or not membership:
            gym_id = request.headers.get("X-Gym-Id") or request.META.get("HTTP_X_GYM_ID")
            qs = GymMembership.objects.select_related("gym").filter(
                user=request.user,
                is_active=True,
                role__in=self.ALLOWED_ROLES,
            )
            if gym_id:
                qs = qs.filter(gym_id=gym_id)
            membership = qs.first()
            if not membership:
                return False
            request.membership = membership
            request.gym = membership.gym

        role = getattr(membership, "role", None)
        return role in self.ALLOWED_ROLES


class SlotManagementView(generics.GenericAPIView):
    """Owner/Staff: GET / POST /api/scheduling/slots/"""

    permission_classes = [SlotPermission]
    queryset = SessionSlot.objects.all()
    serializer_class = SessionSlotSerializer

    def get_queryset(self):
        return SessionSlot.objects.filter(gym=self.request.gym).select_related("sport")

    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(gym=request.gym)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class SlotDetailView(generics.GenericAPIView):
    """Owner/Staff: PATCH / DELETE /api/scheduling/slots/<int:pk>/"""

    permission_classes = [SlotPermission]
    queryset = SessionSlot.objects.all()
    serializer_class = SessionSlotSerializer

    def get_object(self):
        obj = super().get_object()
        if obj.gym_id != self.request.gym.id:
            raise NotFound("Slot not found in your gym.")
        return obj

    def patch(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicScheduleView(generics.ListAPIView):
    """Public unauthenticated schedule for a facility by slug.

    GET /api/discover/<slug:slug>/schedule/
    ?date=YYYY-MM-DD  (optional filter by calendar date)
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    serializer_class = SessionSlotSerializer

    def get_queryset(self):
        slug = self.kwargs.get("slug")
        if not slug:
            raise NotFound("Facility not found.")

        org = (
            Organization.objects.select_related("profile")
            .filter(slug=slug, is_active=True, profile__is_public=True)
            .first()
        )
        if not org:
            raise NotFound("Facility not found.")

        gym = Gym.objects.filter(organization=org).first()
        if not gym:
            return SessionSlot.objects.none()

        qs = (
            SessionSlot.objects.filter(
                gym=gym,
                is_active=True,
                start_time__gte=timezone.now(),
            )
            .select_related("sport")
            .order_by("start_time")
        )

        date_str = self.request.query_params.get("date", "").strip()
        if date_str:
            try:
                target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
                qs = qs.filter(
                    start_time__date__lte=target_date,
                    end_time__date__gte=target_date,
                )
            except ValueError:
                pass

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)