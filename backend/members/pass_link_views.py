from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess

from .models import Member, generate_public_token

Role = GymMembership.Role


class MemberPassLinkView(APIView):
    """Front desk gets (or revokes) the private link to a member's points page."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)  # trainers get 403
    write_roles = (Role.OWNER, Role.RECEPTIONIST)

    def post(self, request, member_id):
        # Looked up inside request.gym only: another gym's member is a 404.
        with transaction.atomic():
            member = get_object_or_404(
                Member.objects.select_for_update(), pk=member_id, gym=request.gym
            )
            if not member.public_token:
                member.public_token = generate_public_token()
                member.save(update_fields=["public_token"])
        return Response({"token": member.public_token})

    def delete(self, request, member_id):
        """Revoke the link. The next POST makes a brand new one."""
        member = get_object_or_404(Member, pk=member_id, gym=request.gym)
        member.public_token = None
        member.save(update_fields=["public_token"])
        return Response(status=204)