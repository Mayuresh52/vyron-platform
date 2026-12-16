from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess

from .models import Member

Role = GymMembership.Role


class MemberPassView(APIView):
    """The scan code for one member's pass. Front desk only; never part of the members list."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)  # trainers get 403
    write_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request, member_id):
        # Looked up inside request.gym only: another gym's member is a 404.
        member = get_object_or_404(Member, pk=member_id, gym=request.gym)
        return Response(
            {
                "id": member.id,
                "full_name": member.full_name,
                "gym_name": request.gym.name,
                "code": f"GM-{member.qr_token}",
            }
        )