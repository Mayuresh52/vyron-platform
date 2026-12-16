# VYRON API Contracts

All endpoints live under `/api/` and require authenticated session + CSRF unless marked Public.
- **Public:** `GET /api/auth/csrf/`, `POST /api/auth/login/`, `POST /api/auth/register-gym/`, `GET /api/receipts/<token>/`, password reset, invitation accept.
- **Core Gym OS:** `/api/gym/`, `/api/gym/logo/`, `/api/plans/`, `/api/subscriptions/`, `/api/members/`, `/api/payments/`, `/api/attendance/`, `/api/attendance/scan/`, `/api/imports/`, `/api/staff/`, `/api/trainer-assignments/`, `/api/workout-plans/`, `/api/reports/`, `/api/loyalty/`.
- **Phase 2+ Additions:** `/api/organizations/`, `/api/public/discover/`, `/api/public/orgs/<slug>/`, `/api/bookings/`.
