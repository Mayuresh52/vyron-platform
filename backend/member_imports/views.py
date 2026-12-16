import csv

from django.http import HttpResponse
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from gyms.models import GymMembership
from gyms.pagination import StandardPagination
from gyms.tenancy import TenantModelViewSet

from .models import MemberImport
from .parsing import COLUMNS, ImportFileError
from .rollback import undo_import
from .serializers import ImportDetailSerializer, ImportSummarySerializer
from .services import confirm_import, create_preview

Role = GymMembership.Role

EXAMPLE_ROW = [
    "Rahul Patil", "9876543210", "rahul@example.com", "male", "1998-05-14",
    "Gandhi Road, Solapur", "9876500000", "Monthly", "2026-11-01", "2026-11-30",
    "1500", "upi",
]  # fmt: skip


class MemberImportViewSet(TenantModelViewSet):
    queryset = MemberImport.objects.select_related("created_by")
    pagination_class = StandardPagination
    # Bulk import is powerful, so it is owner-only.
    read_roles = (Role.OWNER,)
    write_roles = (Role.OWNER,)
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "list":
            return ImportSummarySerializer
        return ImportDetailSerializer

    def create(self, request, *args, **kwargs):
        uploaded = request.FILES.get("file")
        if uploaded is None:
            raise ValidationError({"file": "Attach a .csv or .xlsx file in the 'file' field."})
        try:
            record, ignored = create_preview(
                gym=request.gym, user=request.user, uploaded=uploaded
            )
        except ImportFileError as exc:
            raise ValidationError({"file": str(exc)})
        data = self.get_serializer(record).data
        data["ignored_columns"] = ignored
        return Response(data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        record = self.get_object()  # other gyms' imports are 404 here
        record = confirm_import(record_id=record.pk, gym=request.gym, user=request.user)
        return Response(self.get_serializer(record).data)

    @action(detail=True, methods=["post"])
    def undo(self, request, pk=None):
        record = self.get_object()
        record = undo_import(record_id=record.pk, gym=request.gym, user=request.user)
        return Response(self.get_serializer(record).data)

    @action(detail=False, methods=["get"], url_path="template")
    def template(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="member_import_template.csv"'
        writer = csv.writer(response)
        writer.writerow(COLUMNS)
        writer.writerow(EXAMPLE_ROW)
        return response
