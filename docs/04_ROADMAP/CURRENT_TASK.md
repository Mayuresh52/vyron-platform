# Current Active Task

- **TASK ID:** M3.1.2
- **PHASE:** Phase 3: Consumer Platform - Discovery & Search
- **ASSIGNED ROLES:** Backend Engineer & System Architect
- **STATUS:** In Progress

## Objective
Build `OrganizationProfile` public listing, amenities, operating hours, and profile management API for consumer-facing discovery.

## Background
M3.1.1 (Sport Catalog & OrganizationSport Tagging) has been completed with:
- `sports` Django app with `Sport` catalog and `OrganizationSport` linking
- 8 default VYRON sports seeded via data migration
- REST API: `GET /api/sports/`, `GET/POST/DELETE /api/organizations/<org_id>/sports/`
- `OrganizationSerializer.sports` summary included in `/api/organizations/mine/`
- All 17 sports tests passing

## Files Allowed to Create / Change
- `backend/organizations/models.py` (add OrganizationProfile, Amenity, OperatingHours)
- `backend/organizations/serializers.py` (ProfileSerializer, PublicOrganizationSerializer)
- `backend/organizations/views.py` (PublicOrganizationViewSet, Profile management)
- `backend/organizations/urls.py` (new routes)
- `backend/organizations/migrations/` (new migrations)
- `docs/04_ROADMAP/PROGRESS.md`
- `docs/04_ROADMAP/CURRENT_TASK.md`

## Files Prohibited From Changing
- `frontend/**`
- `backend/gyms/**`, `backend/accounts/**`, `backend/members/**`, `backend/memberships/**`, `backend/payments/**`, `backend/attendance/**`, `backend/loyalty/**`
- `backend/config/settings.py`

## Acceptance Criteria
- [ ] `OrganizationProfile` model with: `organization` (OneToOne), `description`, `website`, `instagram`, `photos[]`, `amenities` (M2M), `cover_image`, `verified_at`
- [ ] `Amenity` model (platform-wide catalog) with categories
- [ ] `OperatingHours` model (per-location, per-day with open/close times)
- [ ] Public `GET /api/organizations/<slug>/` — anonymous read, org-scoped tenant isolation
- [ ] Authenticated `GET/PATCH /api/organizations/current/profile/` — owner/admin manage profile
- [ ] Seed migration for default amenities
- [ ] Tests: public read, owner write, tenant isolation, amenity CRUD