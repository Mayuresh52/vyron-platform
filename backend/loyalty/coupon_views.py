from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from gyms.models import GymMembership
from gyms.tenancy import HasGymAccess
from members.models import Member
from memberships.models import MembershipPlan

from .services import available_coupons

Role = GymMembership.Role


class MemberCouponsView(APIView):
    """GET members/<id>/coupons/?plan=<id>: coupons for the renew form."""

    permission_classes = [HasGymAccess]
    read_roles = (Role.OWNER, Role.RECEPTIONIST)
    write_roles = (Role.OWNER, Role.RECEPTIONIST)

    def get(self, request, member_id):
        plan_id = request.query_params.get("plan", "")
        if not plan_id.isdigit():
            raise ValidationError({"plan": "Choose a plan."})
        member = get_object_or_404(Member, pk=member_id, gym=request.gym)
        plan = get_object_or_404(MembershipPlan, pk=plan_id, gym=request.gym)
        return Response(
            {
                "cp_balance": member.cp_balance,
                "coupons": available_coupons(
                    gym=request.gym, member=member, plan=plan, price=plan.price
                ),
            }
        )