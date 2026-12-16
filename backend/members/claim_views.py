from django.db import transaction
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Member
from .phone import clean_phone
from .serializers import MemberClaimSerializer


class MemberClaimView(APIView):
    """
    POST /api/members/claim/

    Self-service claim endpoint for authenticated users.
    Supports two claim modes:

    1. Pass Token Claim (`token` provided):
       - Verify the member pass token (public_token) using the same mechanism as PublicMemberPassView
       - If already linked to a different user -> 409 Conflict
       - If already linked to request.user -> 200 idempotent
       - Otherwise link and return claimed profile summary

    2. Email / Phone Auto-Match Claim (`mode == "auto"` or no token):
       - Find all active unclaimed members matching user's email (case-insensitive) OR provided phone (normalized to 10 digits)
       - Link all matching profiles in a single atomic transaction
       - Return claimed_count and claimed profiles summary
       - If 0 matches -> 404 with helpful message
    """

    permission_classes = [IsAuthenticated]

    class InputSerializer(serializers.Serializer):
        token = serializers.CharField(required=False, allow_blank=True)
        mode = serializers.ChoiceField(choices=["auto"], required=False)
        phone = serializers.CharField(required=False, allow_blank=True)

        def validate(self, attrs):
            token = (attrs.get("token") or "").strip()
            mode = attrs.get("mode")
            phone = (attrs.get("phone") or "").strip()

            # If token provided, it takes precedence (pass token claim mode)
            if token:
                return attrs

            # Auto-match mode
            if mode == "auto" or not token:
                attrs["mode"] = "auto"
                # Phone is optional in auto mode
                if phone:
                    cleaned = clean_phone(phone)
                    if not cleaned or len(cleaned) != 10:
                        raise serializers.ValidationError(
                            {"phone": "Provide a valid 10-digit mobile number."}
                        )
                    attrs["phone"] = cleaned
                return attrs

            # Should not reach here
            raise serializers.ValidationError("Provide either token or mode=auto.")

    def post(self, request):
        serializer = self.InputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        token = (data.get("token") or "").strip()

        if token:
            return self._claim_by_token(request, token)

        # Auto-match mode
        return self._claim_auto_match(request, data.get("phone"))

    def _claim_by_token(self, request, token):
        """Claim using public_token (pass token)."""
        # Reuse the exact same validation logic as MemberClaimSerializer
        claim_serializer = MemberClaimSerializer(
            data={"public_token": token}, context={"request": request}
        )
        claim_serializer.is_valid(raise_exception=True)
        member = claim_serializer.validated_data["public_token"]

        # Check if already linked to this user (idempotent)
        if member.user_id == request.user.id:
            return Response(
                self._build_profile_summary(member),
                status=status.HTTP_200_OK,
            )

        # Already linked to another user -> 409 Conflict
        if member.user_id:
            return Response(
                {"detail": "This member profile is already linked to another account."},
                status=status.HTTP_409_CONFLICT,
            )

        # Link member to user
        member.user = request.user
        member.save(update_fields=["user"])

        return Response(
            self._build_profile_summary(member),
            status=status.HTTP_200_OK,
        )

    def _claim_auto_match(self, request, phone=None):
        """Auto-match by user email and/or provided phone."""
        user_email = (request.user.email or "").strip().lower()

        if not user_email and not phone:
            return Response(
                {
                    "detail": "No email on your account and no phone provided. "
                    "Please provide a phone number or use a gym QR pass link/token."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        # Build query for unclaimed active members matching email OR phone
        q = Q(is_active=True, user__isnull=True)

        email_q = Q()
        if user_email:
            email_q = Q(email__iexact=user_email)

        phone_q = Q()
        if phone:
            phone_q = Q(phone=phone)

        if not email_q and not phone_q:
            return Response(
                {"detail": "No matching criteria provided."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        members_qs = Member.objects.filter(q & (email_q | phone_q)).select_related(
            "gym", "gym__organization"
        )

        matching = list(members_qs)

        if not matching:
            return Response(
                {
                    "detail": "No unclaimed member profiles found matching your account. "
                    "Ask your gym for a QR pass link or token to claim your profile."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        # Link all matching members in a single atomic transaction
        claimed = []
        with transaction.atomic():
            for member in matching:
                # Double-check still unclaimed (race condition safety)
                if member.user_id is None:
                    member.user = request.user
                    member.save(update_fields=["user"])
                    claimed.append(member)

        if not claimed:
            return Response(
                {
                    "detail": "No unclaimed member profiles found matching your account. "
                    "Ask your gym for a QR pass link or token to claim your profile."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "claimed_count": len(claimed),
                "claimed": [self._build_profile_summary(m) for m in claimed],
            },
            status=status.HTTP_200_OK,
        )

    def _build_profile_summary(self, member):
        """Build the profile summary response for a claimed member."""
        return {
            "id": member.id, "member_id": member.id,
            "full_name": member.full_name,
            "gym_name": member.gym.name,
            "organization_name": member.gym.organization.name
            if member.gym.organization
            else None,
            "cp_balance": member.cp_balance,
        }
