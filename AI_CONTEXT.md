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

## Coding Agent Execution Rule (Claude Sandbox)
- Claude runs in a Linux container without the host Windows `.venv`.
- **DO NOT** run `C:\...`, `pip install`, or `manage.py test` inside the agent shell—edit the code directly and let the user run tests in their Windows terminal.
- Always check the latest numbered migration in `<app>/migrations/` before creating a new migration, and verify all serializer imports/fields against `models.py`.
