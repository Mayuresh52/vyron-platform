import re

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Gym, GymMembership
from .access import catalog_payload, clean_role_permissions
from .tenancy import HasGymAccess
from .wa_report import wa_log_payload

Role = GymMembership.Role

# 15 characters: 2 digits, 5 letters, 4 digits, 1 letter, 1 letter or digit, "Z",
# 1 letter or digit. This only checks the SHAPE, it does not prove the number is real.
GST_PATTERN = re.compile(r"^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$")
PHONE_PATTERN = re.compile(r"^[0-9+\-()\s]{7,20}$")

WA_KEYS = {"dues", "expired", "expiring", "greeting"}
WA_PLACEHOLDERS = {"member_name", "gym_name", "plan_name", "expiry_date", "amount_due"}


class GymProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Gym
        # Only these can ever be changed. Everything else on Gym is off limits.
        fields = [
            "name", "address", "city", "state",
            "contact_phone", "gst_number", "gst_rate", "timings",
            "wa_templates", "expiring_days", "grace_days", "block_on_dues",
            "role_permissions", "card_checkin_enabled",
            "auto_wa_enabled", "auto_wa_expired", "auto_wa_test_mode",            
            "code",
        ]
        read_only_fields = ["code"]
        extra_kwargs = {
            "expiring_days": {"min_value": 1, "max_value": 30},
            "grace_days": {"min_value": 0, "max_value": 30},
        }

    def validate_name(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("The gym name cannot be empty.")
        return value

    def validate_contact_phone(self, value):
        value = value.strip()
        if value and not PHONE_PATTERN.match(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_gst_number(self, value):
        value = value.strip().upper()
        if value and not GST_PATTERN.match(value):
            raise serializers.ValidationError(
                "A GST number has 15 characters, for example 27ABCDE1234F1Z5."
            )
        return value

    def validate_wa_templates(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Templates must be an object.")
        clean = {}
        for key, text in value.items():
            if key not in WA_KEYS:
                raise serializers.ValidationError(f"Unknown template '{key}'.")
            if not isinstance(text, str):
                raise serializers.ValidationError("Each template must be text.")
            text = text.strip()
            if len(text) > 500:
                raise serializers.ValidationError("A template can have at most 500 characters.")
            unknown = set(re.findall(r"\{(\w+)\}", text)) - WA_PLACEHOLDERS
            if unknown:
                names = ", ".join("{" + u + "}" for u in sorted(unknown))
                raise serializers.ValidationError(f"Unknown placeholder: {names}.")
            if text:
                clean[key] = text
        return clean

    def validate_role_permissions(self, value):
        try:
            return clean_role_permissions(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))


class GymProfileView(APIView):
    """The owner reads and edits the details of their own gym."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)

    def get(self, request):
        data = {**GymProfileSerializer(request.gym).data, "wa_log": wa_log_payload(request.gym)}
        data["permission_catalog"] = catalog_payload()
        return Response(data)

    def patch(self, request):
        serializer = GymProfileSerializer(request.gym, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        data = dict(serializer.data)
        data["permission_catalog"] = catalog_payload()
        return Response(data)
