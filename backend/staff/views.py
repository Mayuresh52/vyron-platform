import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess
from trainers.models import TrainerAssignment

from .models import Invitation
from .serializers import (
    InvitationCreateSerializer,
    InvitationSerializer,
    InvitationAcceptSerializer,
    StaffMemberSerializer,
    StaffRoleUpdateSerializer,
)


User = get_user_model()


class InvitationListCreateView(APIView):
    permission_classes = [IsAuthenticated, HasGymAccess]

    read_roles = [GymMembership.Role.OWNER]
    write_roles = [GymMembership.Role.OWNER]

    def get(self, request):
        invitations = Invitation.objects.filter(gym=request.gym)
        serializer = InvitationSerializer(invitations, many=True)
        return Response(serializer.data)

    def post(self, request):
        input_serializer = InvitationCreateSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)

        email = input_serializer.validated_data["email"]
        role = input_serializer.validated_data["role"]

        existing_user = User.objects.filter(email__iexact=email).first()
        if existing_user:
            active_membership = GymMembership.objects.filter(
                user=existing_user,
                is_active=True,
            ).first()
            if active_membership:
                return Response(
                    {"detail": "This user already belongs to an active gym."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        pending_invitation = Invitation.objects.filter(
            gym=request.gym,
            email__iexact=email,
            accepted_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).exists()

        if pending_invitation:
            return Response(
                {"detail": "A pending invitation already exists for this email."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = timezone.now() + timedelta(hours=72)

        with transaction.atomic():
            invitation = Invitation.objects.create(
                gym=request.gym,
                email=email,
                role=role,
                token_hash=token_hash,
                expires_at=expires_at,
                created_by=request.user,
            )

            frontend_url = getattr(
                settings,
                "FRONTEND_URL",
                "http://localhost:5173",
            ).rstrip("/")

            invitation_url = (
                f"{frontend_url}/staff/accept-invitation"
                f"?token={raw_token}"
            )
            if settings.DEBUG:
                print("\n========== INVITATION DEBUG ==========")
                print("EMAIL:", email)
                print("INVITATION URL:", invitation_url)
                print("======================================\n")

            send_mail(
                subject=f"Invitation to join {request.gym.name}",
                message=(
                    f"You have been invited to join {request.gym.name} "
                    f"as a {role}.\n\n"
                    f"Accept your invitation using this link:\n"
                    f"{invitation_url}\n\n"
                    f"This invitation expires in 72 hours."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[email],
                fail_silently=False,
            )

        return Response(
            {
                "message": "Invitation created successfully.",
                "invitation": InvitationSerializer(invitation).data,
            },
            status=status.HTTP_201_CREATED,
        )


@method_decorator(csrf_protect, name="dispatch")
class InvitationAcceptView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "invitation_accept"

    def post(self, request):
        serializer = InvitationAcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_token = serializer.validated_data["token"]
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

        with transaction.atomic():
            invitation = (
                Invitation.objects.select_for_update()
                .select_related("gym")
                .filter(token_hash=token_hash)
                .first()
            )

            if invitation is None:
                return Response(
                    {"detail": "Invalid invitation."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if invitation.is_accepted:
                return Response(
                    {"detail": "This invitation has already been used."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if invitation.is_expired:
                return Response(
                    {"detail": "This invitation has expired."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not invitation.gym.is_active:
                return Response(
                    {"detail": "This gym is currently inactive."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            email = invitation.email.strip().lower()
            user = User.objects.filter(email__iexact=email).first()

            if user:
                if not request.user.is_authenticated:
                    return Response(
                        {
                            "detail": (
                                "An account with this email already exists. "
                                "Please log in before accepting the invitation."
                            )
                        },
                        status=status.HTTP_401_UNAUTHORIZED,
                    )

                if request.user.pk != user.pk:
                    return Response(
                        {"detail": "Log in using the invited email address."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            else:
                if request.user.is_authenticated:
                    return Response(
                        {"detail": "Your account does not match this invitation."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                full_name = serializer.validated_data.get("full_name", "").strip()
                password = serializer.validated_data.get("password", "")

                if not full_name or not password:
                    return Response(
                        {"detail": "Full name and password are required."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                try:
                    validate_password(password)
                except DjangoValidationError as error:
                    return Response(
                        {"password": list(error.messages)},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                user = User.objects.create_user(
                    email=email,
                    password=password,
                    full_name=full_name,
                )

            membership = (
                GymMembership.objects.select_for_update()
                .filter(
                    user=user,
                    gym=invitation.gym,
                )
                .first()
            )

            active_membership = GymMembership.objects.filter(
                user=user,
                is_active=True,
            ).first()

            if active_membership:
                if active_membership.gym_id == invitation.gym_id:
                    return Response(
                        {"detail": "You already belong to this gym."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                return Response(
                    {
                        "detail": (
                            "You already have an active membership "
                            "with another gym."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            if membership:
                membership.role = invitation.role
                membership.is_active = True
                membership.save(update_fields=["role", "is_active"])
            else:
                GymMembership.objects.create(
                    user=user,
                    gym=invitation.gym,
                    role=invitation.role,
                    is_active=True,
                )

            invitation.accepted_at = timezone.now()
            invitation.save(update_fields=["accepted_at"])

        return Response(
            {
                "message": "Invitation accepted successfully.",
                "gym": invitation.gym.name,
                "role": invitation.role,
                "email": user.email,
            },
            status=status.HTTP_200_OK,
        )


class StaffListView(APIView):
    permission_classes = [IsAuthenticated, HasGymAccess]

    read_roles = [GymMembership.Role.OWNER]
    write_roles = [GymMembership.Role.OWNER]

    def get(self, request):
        staff_members = (
            GymMembership.objects
            .filter(
                gym=request.gym,
                role__in=[
                    GymMembership.Role.RECEPTIONIST,
                    GymMembership.Role.TRAINER,
                ],
            )
            .select_related("user")
            .order_by("-created_at")
        )

        serializer = StaffMemberSerializer(staff_members, many=True)
        return Response(serializer.data)


class StaffMemberDetailView(APIView):
    permission_classes = [IsAuthenticated, HasGymAccess]

    read_roles = [GymMembership.Role.OWNER]
    write_roles = [GymMembership.Role.OWNER]

    def get_staff_member(self, request, membership_id):
        return get_object_or_404(
            GymMembership.objects.select_related("user"),
            id=membership_id,
            gym=request.gym,
            role__in=[
                GymMembership.Role.RECEPTIONIST,
                GymMembership.Role.TRAINER,
            ],
        )

    def _release_trainer_assignments(self, staff_member):
        TrainerAssignment.objects.filter(
            gym=staff_member.gym,
            trainer=staff_member,
            is_active=True,
        ).update(is_active=False, unassigned_at=timezone.now())

    def patch(self, request, membership_id):
        staff_member = self.get_staff_member(request, membership_id)

        serializer = StaffRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_role = serializer.validated_data["role"]
        with transaction.atomic():
            if (
                staff_member.role == GymMembership.Role.TRAINER
                and new_role != GymMembership.Role.TRAINER
            ):
                self._release_trainer_assignments(staff_member)
            staff_member.role = new_role
            staff_member.save(update_fields=["role"])

        return Response(
            {
                "message": "Staff role updated successfully.",
                "staff_member": StaffMemberSerializer(staff_member).data,
            }
        )

    def delete(self, request, membership_id):
        staff_member = self.get_staff_member(request, membership_id)

        if not staff_member.is_active:
            return Response(
                {"detail": "This staff member is already inactive."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            self._release_trainer_assignments(staff_member)
            staff_member.is_active = False
            staff_member.save(update_fields=["is_active"])

        return Response(
            {"message": "Staff member deactivated successfully."},
            status=status.HTTP_200_OK,
        )


class InvitationRevokeView(APIView):
    permission_classes = [IsAuthenticated, HasGymAccess]

    read_roles = [GymMembership.Role.OWNER]
    write_roles = [GymMembership.Role.OWNER]

    def delete(self, request, invitation_id):
        invitation = get_object_or_404(
            Invitation,
            id=invitation_id,
            gym=request.gym,
        )

        if invitation.is_accepted:
            return Response(
                {"detail": "An accepted invitation cannot be revoked."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        invitation.delete()

        return Response(
            {"message": "Invitation revoked successfully."},
            status=status.HTTP_200_OK,
        )