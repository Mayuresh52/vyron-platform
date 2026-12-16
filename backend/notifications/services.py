from .models import Notification


def notify_owner(gym, actor, kind, message):
    Notification.objects.create(gym=gym, actor=actor, kind=kind, message=message[:300])