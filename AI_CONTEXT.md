# VYRON Platform — Master AI Engineering Context

> **READ THIS FIRST.** Every AI agent working on VYRON must read this file, `docs/02_ENGINEERING/AGENT_CHARTERS.md`, and `docs/04_ROADMAP/CURRENT_TASK.md` before inspecting or modifying code.

## 1. What VYRON Is
VYRON ("Own Your Performance") is a unified sports and fitness ecosystem connecting consumers with gyms, sports clubs, academies, turf/court facilities, coaches, and sports equipment sellers through one global identity.

### Three-Layer Modular Monolith Architecture
1. **Layer A — Consumer Platform:** Discovery, location/sport/budget search, public profiles, multi-org memberships, turf/court bookings, VYRON Store, loyalty/rewards, events/tournaments, community.
2. **Layer B — Business Operating Systems:** Configurable modules on shared infrastructure — **Gym OS** (live baseline), **Club OS**, **Academy OS**, **Facility OS**, **Coach OS**, and **Seller OS**.
3. **Layer C — Shared Platform Core:** Global `User` identity, `Organization` -> `Location` -> `Facility` -> `Resource` hierarchy, RBAC permissions, unified payments/settlements, notifications, auditable CP loyalty ledger, analytics.

## 2. Verified Baseline (`vyron-gym-saas`)
- **Backend:** Python 3.12+, Django 6.1.3, Django REST Framework 3.18.3, PostgreSQL (Neon), Gunicorn.
- **Frontend:** React 19, Vite 8, Tailwind CSS 4, Lucide Icons.
- **Existing Live Modules:** `accounts`, `gyms`, `memberships`, `members`, `payments`, `attendance` (manual, QR pass, USB RFID card, expiry grace rules), `loyalty` (append-only `PointTransaction` CP ledger + 7-tier ranks), `member_imports`, `staff`, `trainers`, `workouts`, `reports`, `notifications`.

## 3. Non-Negotiable Engineering Rules
1. **Never break Gym OS:** Existing gym management endpoints, models, and tenant isolation must remain backward-compatible.
2. **Strict Tenant Isolation:** Every organization-owned model inherits tenant scoping; never trust organization/gym IDs sent from the frontend.
3. **One Global Identity:** One `User` account can hold memberships, bookings, and staff/owner roles across multiple organizations.
4. **Separate Concepts:** Memberships, coaching enrolments, and facility slot bookings are distinct domain models.
5. **Financial & Loyalty Integrity:** Payments and CP transactions are append-only ledgers inside atomic database transactions.
6. **Concurrency Safety:** Facility bookings must enforce database-level overlap constraints (`ExclusionConstraint` / `select_for_update`) to prevent double bookings.
7. **Workflow Discipline:** Investigate -> Propose -> Approve -> Implement -> Verify (Tests + Security) -> Update Docs. Never code before plan approval.

---
---

## 4. Milestone Tracker

### M2 — Consumer Discovery & Multi-Org Identity (COMPLETED)

**M2.1: Organization & Location Models + Owner Settings — DONE**
- `Organization` model with `owner` (FK to User) and metadata.
- `Location` model linked to `Organization` (FK); `Gym.organization` is a **OneToOneField** to `Organization` for backward compatibility (a Gym IS a Location in the Gym OS).
- `Gym` has **no `timezone` field** — timezone lives on `Location`.
- `Settings` → *Organization & Branches* page lets owners manage organization details and locations.
- Tenant isolation preserved via `TenantOwnedModel` on all org-scoped models.

**M2.2: Sports Discovery + Public Directory + Member Portal — DONE**
- **`sports` app** with `Sport` model and seeded sport taxonomy.
- **`GET /api/discover/`** — location/sport/budget/availability search with `sports` filter.
- **Public `/explore`** directory page and **`/explore/:slug`** facility detail pages.
- **Owner `Settings` → *Public Directory*** (`PublicProfileSettings`) — toggle public visibility, set slug, hero image, description, amenities, sports offered.
- **Authenticated `/portal`** — member-facing dashboard.
- **`GET /api/members/portal-summary/`** (`backend/members/portal_views.py`) — returns linked `Member` profiles across all organizations, active membership plans, recent attendance count (30 days), and total CP loyalty balance.
- Tests: `backend/members/test_portal.py` covers multi-gym profiles, unauthenticated rejection, and cross-user isolation.

### M3 — Member Self-Service & Booking (ACTIVE)

**M3.1 (Done): Member Self-Claim & Portal Linking** — verified with `members.test_claim` + `members.test_portal` + 805 regression tests.
- `POST /api/members/claim/` — claim a member profile via `public_token` (from QR pass page) or email/phone match.
- `ClaimMembershipModal` component in `/portal` for guided self-claim flow.
- Creates/updates `OrganizationMember` with role `"member"` (never downgrades existing higher roles: owner, admin, trainer, receptionist, coach).
- Links `Member.user` to authenticated `User` (enforced by unique constraint: one active member per user per gym).

**M3.2 (Done): Batch, Class & Slot Scheduling** — verified with `scheduling.tests` + Vite build.
- `scheduling` app with `SessionSlot` model.
- **`/api/scheduling/slots/`** — CRUD for Gym owner/staff scoped strictly to their own `Gym` (cross-tenant isolation: Gym A cannot list/edit/delete Gym B's slots).
- Validation rejects `end_time <= start_time` and `capacity < 1`.
- **`/api/discover/<org_slug>/schedule/`** — public endpoint returns upcoming active slots with `spots_left`, excludes past or inactive slots, returns 404 for private/non-existent organizations.
- `FacilityScheduleSection` component in `/portal` for slot grid display.
- `ScheduleSettings` owner page to toggle public visibility and manage slot settings.

**M3.3 (Done): Portal Slot Reservations & Waitlists** — verified with `scheduling.test_bookings` + Vite build.
- `SlotBooking` model with `CONFIRMED`/`WAITLISTED`/`CANCELLED` statuses.
- **`/api/scheduling/slots/<id>/book/`** — book a slot (CONFIRMED if spots available, WAITLISTED if full); auto-attaches `Member` profile if user has one at that gym.
- **`/api/scheduling/bookings/<id>/cancel/`** — cancel a booking; promotes oldest waitlisted user to CONFIRMED when waitlist exists (keeps `booked_count == capacity`); decrements `booked_count` when no waitlist.
- **`/api/scheduling/my-bookings/`** — returns only the authenticated user's bookings.
- Validation rejects booking/cancelling past slots (returns 400).
- Duplicate active booking by same user on same slot returns 409 Conflict.
- Booking a full slot places user on WAITLISTED without exceeding capacity.

**M3.4 (Done): Unified QR Pass Wallet, Assigned Workouts & GST Receipts** — verified with `members.test_portal_wallet` + Vite build.
- **`/api/members/portal/passes/`** — returns all active claimed `Member` profiles with gym name, organization, membership plan status/expiry, CP balance, `public_token`, and pass URL (`/m/${public_token}`) for QR code rendering.
- **`/api/members/portal/workouts/`** — returns all active/assigned workout plans across claimed member profiles, including gym name, trainer name, plan title, schedule/days, exercises/sets/reps/rest/notes, and assignment date.
- **`/api/members/portal/receipts/`** — returns payment history and GST invoice details (receipt number, gym name, GSTIN, plan name, base amount, CGST/SGST/IGST breakdown, total paid, payment mode, payment date, receipt view/download URL).
- **Frontend `PortalPassWallet.jsx`** — renders each claimed gym membership pass with live scannable QR code (via `qrcode` package), member name, active plan badge, validity dates, CP balance, and full-screen pass link.
- **Frontend `PortalWorkoutsCard.jsx`** — displays assigned workout routines grouped by gym/day with expandable exercise breakdown (sets, reps, rest, superset, trainer notes) and clean empty state.
- **Frontend `PortalReceiptsCard.jsx`** — lists past payments with receipt number, date, plan, GST breakup, amount in ₹, and one-click "View / Print / Download" actions matching VYRON's existing GST receipt layout.
- All 3 cards integrated into `MemberPortal.jsx` alongside `MyBookingsCard` using VYRON's dark slate + emerald aesthetic (`bg-slate-950`, `border-slate-800`, `emerald-400/500`).
- Strict ownership isolation: every endpoint requires `IsAuthenticated` and scopes to `Member.objects.filter(user=request.user, is_active=True)`.

**M5 (Done): Online UPI / Razorpay Payments & Automated GST Receipts** — verified with `payments.tests_online` + Vite build.
- **`config/settings.py`** — `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` env-backed (default empty in dev/test).
- **`payments/models.py`** — `OnlinePaymentOrder(TenantOwnedModel)`: member, subscription, plan, purpose (dues/renewal), amount, currency, razorpay_order_id (unique), razorpay_payment_id, razorpay_signature, status (created/paid/failed), payment (OneToOne to Payment), initiated_by, paid_at.
- **`payments/migrations/0005_onlinepaymentorder.py`** — migration for `OnlinePaymentOrder`.
- **`payments/razorpay_service.py`** — zero-dependency urllib client + `create_razorpay_order()`, `verify_razorpay_signature()`, `verify_webhook_signature()`, `settle_online_order()` (atomic, idempotent via `select_for_update`).
- **`payments/online_views.py`** — `POST /api/payments/online/create-order/` (server-side amount calc), `POST /api/payments/online/verify/` (HMAC + idempotent settle), `POST /api/payments/online/webhook/` (AllowAny, CSRF-exempt, `payment.captured`), `GET /api/payments/online/options/` (dues + plans per gym).
- **`payments/urls.py`** — registers all 4 online endpoints.
- **`payments/tests_online.py`** — cross-user isolation (403), server-side amount enforcement, valid HMAC → 1 Payment + 1 Receipt + CP bonus, idempotency (verify twice / verify + webhook = 1 Payment), invalid signature → 400/order stays created.
- **Frontend `PortalPayModal.jsx`** — Pay Dues / Renew Plan modal: loads options, creates Razorpay order, opens `checkout.razorpay.com/v1/checkout.js` (lazy-loaded), verifies on handler callback, shows confirmation with receipt code.
- **Frontend `PortalPassWallet.jsx`** — "Clear Dues / Renew" button on each active plan pass card that opens `PortalPayModal`; on success refreshes passes/CP automatically.
- **Frontend `src/utils/razorpay.js`** — `loadRazorpay()` lazy-loads checkout.js on demand.
- Strict ownership: every endpoint requires `IsAuthenticated`; `create-order` verifies `Member.objects.filter(id=member_id, user=request.user, is_active=True)`; `verify` checks `order.member.user_id == request.user.id`.

**M6 (Done): Paid Class & Turf Slot Booking via Razorpay** — verified with `scheduling.tests_paid_booking` + Vite build.
- **`scheduling/models.py`** — `SessionSlot`: added `price` (DecimalField, default 0) and `free_for_members` (BooleanField, default True) for flexible pricing.
- **`payments/models.py`** — `OnlinePaymentOrder`: added `slot` (FK), `booking` (FK), and `purpose="slot_booking"` choice.
- **`payments/migrations/0007_onlinepaymentorder_slot_booking.py`** + **`scheduling/migrations/0003_sessionslot_price_free_for_members.py`** — migrations.
- **`payments/razorpay_service.py`** — `settle_slot_booking()` atomic settlement with `select_for_update()` on order + slot; idempotent (1 Payment + 1 Receipt + 1 Booking even if verify called twice or webhook + verify).
- **`payments/online_views.py`** — `POST /api/payments/online/slot-order/` (server-side slot.price, capacity check, free_for_members logic), `POST /api/payments/online/slot-verify/` (HMAC + atomic settle), webhook handles `payment.captured` for slot bookings.
- **`scheduling/booking_views.py`** — `POST /api/scheduling/slots/<id>/book/` now returns `402 Payment Required` for paid slots without a verified `OnlinePaymentOrder`; free slots (price=0 OR free_for_members + active membership) book instantly.
- **`scheduling/tests_paid_booking.py`** — free slots, member free_with_membership, non-member requires payment, direct unpaid rejected, server-side amount, full/duplicate rejection, valid HMAC → 1 Booking + 1 Payment + 1 Receipt, idempotent verify, invalid signature, waitlist not charged, webhook idempotency.
- Strict ownership: every endpoint requires `IsAuthenticated`; slot-order verifies user owns the member profile at that gym; verify checks `order.initiated_by == request.user`.

---

## 5. Key Engineering Conventions (Avoid Recurring Pitfalls)

| Area | Convention | Rationale |
|------|------------|-----------|
| **User Auth** | Custom `User` model authenticates via **`email` + `full_name`** (NO `username` field). | Email is the unique identifier; `full_name` required at registration. |
| **Organization** | `Organization` **requires `owner=<User>`**; created at signup. | Every org has a single accountable owner. |
| **Gym ↔ Organization** | `Gym.organization` is a **`OneToOneField`** (not FK). `Gym` has **no `timezone` field**. | `Gym` is a legacy alias for a `Location` in Gym OS; timezone lives on `Location`. |
| **Member Identity** | `Member` has **no `member_code` field**. Uses `qr_token` (24-char hex) and `public_token` (url-safe) for public links. | Tokens are unguessable; no sequential codes. |
| **Subscription Snapshots** | `MemberSubscription` stores **`plan_name`** and **`price`** directly (copied at purchase). | Price changes never rewrite history; subscriptions are immutable after creation. |
| **Test Runner (Windows)** | Path: `C:\Users\mayur\gym-saas\backend\.venv\Scripts\python.exe manage.py test` | Agent sandbox is Linux without the host `.venv` — never run this inside the agent. |

---

## 6. Repository Structure (Key Apps)

```
backend/
├── accounts/         # Custom User, auth, OrganizationMember RBAC
├── organizations/    # Organization, Location models + PublicProfileSettings
├── sports/           # Sport taxonomy + discovery endpoint
├── gyms/             # Gym (tenant), tenancy, timeutils
├── members/          # Member, MemberProfileSerializer, portal_views, claim flow
├── memberships/      # MembershipPlan, MemberSubscription
├── payments/         # Payment ledger, receipts
├── attendance/       # Attendance (check-ins, one/day constraint)
├── loyalty/          # PointTransaction (append-only CP ledger), RewardTier
├── member_imports/   # CSV import with rollback
├── staff/            # Staff roles, shifts
├── trainers/         # Trainer assignments, schedules
├── workouts/         # Workout plans, logs
├── reports/          # Analytics, revenue, retention
├── notifications/    # In-app, email, push
└── config/           # Django settings, urls

frontend/
└── src/
    ├── pages/
    │   ├── explore/          # Public directory + facility detail
    │   ├── portal/           # Member dashboard + claim modal
    │   ├── settings/         # Owner settings (Org, Public Directory)
    │   └── ...
    └── components/
```

---

## 7. Coding Agent Execution Rule (Claude Sandbox)
- Claude runs in a Linux container **without the host Windows `.venv`**.
- **DO NOT** run `C:\...`, `pip install`, or `manage.py test` inside the agent shell — edit the code directly and let the user run tests in their Windows terminal.
- Always check the latest numbered migration in `<app>/migrations/` before creating a new migration, and verify all serializer imports/fields against `models.py`.