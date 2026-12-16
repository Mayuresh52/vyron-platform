from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.tenancy import TenantModelViewSet

from .models import Notification
from .serializers import NotificationSerializer

Role = GymMembership.Role


class NotificationViewSet(TenantModelViewSet):
    """The owner's inbox. Created by the server only, never by the client."""

    queryset = Notification.objects.all()
    serializer_class = NotificationSerializer
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        raise MethodNotAllowed("POST")

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        unread = queryset.filter(is_read=False).count()
        data = self.get_serializer(queryset[:50], many=True).data
        return Response({"unread": unread, "results": data})

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        return Response(self.get_serializer(notification).data)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({"updated": updated})