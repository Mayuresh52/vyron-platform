# Current Active Task

- **TASK ID:** M3.2.1
- **PHASE:** Phase 3: Consumer Platform - Discovery & Search
- **ASSIGNED ROLES:** Backend Engineer, Frontend Engineer & System Architect
- **STATUS:** In Progress

## Objective
Build shareable Facility Detail page `/explore/:slug` + "Explore Facilities" link on `LandingPage.jsx` for consumer-facing facility discovery.

## Background
M3.1.3 (Public Discovery API) has been completed with:
- `GET /api/discover/` — paginated, filterable list of organizations with sports, amenities, locations
- `GET /api/discover/<slug>/` — detailed public profile with photos, amenities, operating hours, sports, reviews
- Frontend `/explore` directory page with search, sport filters, location autocomplete, grid view
- Anonymous read access with org-scoped tenant isolation

## Files Allowed to Create / Change
- `backend/organizations/models.py` (add Facility model linked to Location)
- `backend/organizations/serializers.py` (FacilitySerializer, PublicFacilitySerializer)
- `backend/organizations/views.py` (PublicFacilityViewSet)
- `backend/organizations/urls.py` (new routes)
- `backend/organizations/migrations/` (new migrations)
- `frontend/src/pages/ExploreFacility.jsx` (shareable detail page)
- `frontend/src/components/LandingPage.jsx` (add "Explore Facilities" link)
- `frontend/src/api.js` (add facility discovery methods)
- `docs/04_ROADMAP/PROGRESS.md`
- `docs/04_ROADMAP/CURRENT_TASK.md`

## Files Prohibited From Changing
- `backend/gyms/**`, `backend/accounts/**`, `backend/members/**`, `backend/memberships/**`, `backend/payments/**`, `backend/attendance/**`, `backend/loyalty/**`
- `backend/config/settings.py`

## Acceptance Criteria
- [ ] `Facility` model with: `location` FK, `name`, `slug`, `description`, `sports` (M2M), `amenities` (M2M), `photos[]`, `cover_image`, `capacity`, `pricing_notes`, `is_active`
- [ ] Public `GET /api/discover/facilities/<slug>/` — anonymous read, full facility detail
- [ ] Frontend `/explore/:slug` page — hero image, sport badges, amenity icons, operating hours, location map embed, CTA buttons
- [ ] `LandingPage.jsx` — prominent "Explore Facilities" link/button navigating to `/explore`
- [ ] Shareable URLs with SEO-friendly meta tags
- [ ] Tests: public read, tenant isolation, slug uniqueness per location