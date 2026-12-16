#milestone 3
from rest_framework import serializers


class GymScopedPrimaryKeyField(serializers.PrimaryKeyRelatedField):
    """A foreign-key field that only accepts records from the current gym.

    An ID belonging to another gym is rejected as 'does not exist', so a
    client can never attach another tenant's plan or member to its own data.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        return queryset.filter(gym=self.context["request"].gym)