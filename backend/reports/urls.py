from django.urls import path

from .statistics import StatisticsView
from .views import (
    AttendanceReportView,
    DuesReportView,
    MemberListView,
    MemberStatsView,
    PlanDetailReportView,
    RecentPaymentsView,
    RenewalReportView,
    RevenueReportView,
    AlertsView,
    SearchView,
)

urlpatterns = [
    path("reports/revenue/", RevenueReportView.as_view(), name="report-revenue"),
    path("reports/attendance/", AttendanceReportView.as_view(), name="report-attendance"),
    path("reports/renewals/", RenewalReportView.as_view(), name="report-renewals"),
    path("reports/members/", MemberStatsView.as_view(), name="report-members"),
    path("reports/member-list/", MemberListView.as_view(), name="report-member-list"),
    path("reports/plans/<int:plan_id>/", PlanDetailReportView.as_view(), name="report-plan-detail"),
    path("reports/dues/", DuesReportView.as_view(), name="report-dues"),
    path("reports/recent-payments/", RecentPaymentsView.as_view(), name="report-recent-payments"),
    path("reports/alerts/", AlertsView.as_view(), name="report-alerts"),    
path("reports/search/", SearchView.as_view(), name="report-search"),
    path("reports/statistics/", StatisticsView.as_view(), name="report-statistics"),
]