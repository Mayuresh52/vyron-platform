# VYRON Development Progress Tracker

**Last Updated:** 2026-12-16  
**Active Phase:** Phase 2 — Universal Organization & Multi-Org Identity

## Completed
- [x] Verified Gym OS Baseline (`vyron-gym-saas`)
- [x] Phase 0: Full codebase audit & VYRON Blueprint v1.0 documentation
- [x] Phase 1 (Track A): Live Gym Pilot Hardening
- [x] **M2.2.1:** OrganizationMember Multi-Org Identity Model & Backfill
- [x] **M2.2.2:** Active Organization Context Switcher & Multi-Org Access
- [x] **M2.2.3:** Member-User Link & Self-Service Claim (13/13 tests passing)
- [x] **M2.2.4:** OrganizationSwitcher UI & X-Organization-ID Headers (Phase 2 complete)
- [x] **M3.1.1:** Sport Catalog & OrganizationSport Tagging (17/17 tests passing)
- [x] **M3.1.2:** OrganizationProfile Public Listing, Amenities, Operating Hours & Profile API
- [x] **M3.1.3:** Public Discovery API `GET /api/discover/` & `GET /api/discover/<slug>/` + Frontend `/explore` Directory Page

## Active / Upcoming
- [ ] **M3.2.1:** Shareable Facility Detail Page `/explore/:slug` + "Explore Facilities" Link on LandingPage
- [ ] **M3.2.2:** Facility Booking Flow (slot selection, hold, confirmation)
- [ ] **M3.2.3:** Membership Purchase Flow (plan selection, payment, activation)

## M2.1.3 Implementation Details

### Files Created
- `backend/organizations/serializers.py` - Organization and Location serializers with validation
- `backend/organizations/views.py` - Organization APIView and Location ViewSet
- `backend/organizations/urls.py` - URL routing for `/api/organizations/current/` and `/api/organizations/locations/`
- `backend/organizations/tests_api.py` - API tests for CRUD operations

### Files Modified
- `backend/config/urls.py` - Added `path("api/", include("organizations.urls"))`

### API Endpoints Implemented

#### Organization API (`/api/organizations/current/`)
- `GET` - Retrieve current user's organization details
- `PATCH` - Update organization (owner only)
- Returns full organization data with nested locations

#### Location API (`/api/organizations/locations/`)
- `GET` (list) - List all locations in user's organization
- `GET` (retrieve) - Get specific location details
- `POST` - Create new location (owner only)
- `PATCH` - Update location (owner only)
- `PUT` - Full update location (owner only)
- `DELETE` - Soft delete (deactivates with `is_active=False`)

### Security Features Implemented

1. **HasOrganizationAccess Permission** - Extends `HasGymAccess` and requires `gym.organization` to exist
2. **Role-Based Access Control**:
   - Owner: Full CRUD access
   - Receptionist: Read-only access to locations
   - Trainer: Read-only access to locations
3. **Primary Location Protection**:
   - Cannot deactivate primary location without an alternative primary
   - Setting `is_primary=True` on a new location automatically unsets `is_primary=False` on others
   - DB constraint `one_primary_location_per_org` prevents duplicates
4. **Cross-Tenant Isolation**: Returns 404 when accessing another organization's data

## M2.1.1 Implementation Details

### Files Created
- `backend/organizations/__init__.py` - App package marker
- `backend/organizations/apps.py` - Django app config
- `backend/organizations/models.py` - Organization and Location models
- `backend/organizations/admin.py` - Admin registration
- `backend/organizations/tests.py` - Unit tests
- `backend/organizations/migrations/__init__.py` - Migrations package
- `backend/organizations/migrations/0001_initial.py` - Initial migration

### Files Modified
- `backend/config/settings.py` - Added "organizations" to INSTALLED_APPS
- `backend/gyms/models.py` - Added `organization` OneToOneField (backward compatible)
- `backend/gyms/migrations/0012_gym_organization.py` - Schema migration

### Models Implemented
- **Organization**: name, slug (auto-generated), org_type (TextChoices), owner, contact, flags, timestamps
- **Location**: organization FK, name, is_primary, address fields, geolocation, timings
- **Gym.organization**: nullable OneToOneField for backward compatibility

### Bug Fixes Applied (M2.1.1 Verification)
Three critical issues were fixed:

1. **Location.save() constraint handling** - Removed `self.full_clean()` from `Location.save()` to let Django's database layer enforce the `one_primary_location_per_org` constraint and raise the proper `IntegrityError`. Django convention is to let the database enforce constraints, not Python validation in `save()`.

2. **test_org_type_choices iteration** - Fixed iteration from `Organization.OrgType.values` (plain strings) to `Organization.OrgType` (enum members) so `.label` attribute access works correctly.

3. **test_location_address_fields Decimal precision** - Fixed latitude/longitude test values from floats (`19.0760`, `72.8777`) to proper `Decimal("17.659918")` and `Decimal("75.906391")` to match `DecimalField(max_digits=9, decimal_places=6)` constraint.

## M2.1.2 Implementation Details

### Files Created
- `backend/gyms/migrations/0013_backfill_gym_organizations.py` - Backfill migration with `forward_backfill()` and `reverse_backfill()` functions

### Files Modified
- `backend/gyms/serializers.py` - Updated `GymRegistrationSerializer.create()` to auto-create Organization and Location

### Backfill Migration Logic
The `forward_backfill()` function:
- Iterates over all Gyms without an `organization`
- Finds the owner user from `GymMembership` (ordered by `created_at`, `id`)
- Creates Organization with auto-generated unique slug
- Creates primary Location with gym address details
- Links `gym.organization` to the new Organization
- Safely skips Gyms without an owner (orphaned/test gyms)

The `reverse_backfill()` function:
- Removes organization links for auto-created gym-type organizations
- Deletes associated locations and organizations
- Preserves manually created organizations

### Registration Auto-Provisioning
When a new gym registers via `POST /api/auth/register-gym/`:
1. Creates User and Gym as before
2. Creates `Organization` with `org_type="gym"`, linked to the user as owner
3. Creates primary `Location` named "Main Branch" with gym's address info
4. Links `gym.organization = org`

## M2.2.1 Implementation Details — OrganizationMember Model & Backfill

### Files Created
- `backend/organizations/models.py` - Added `OrganizationMember` model with role-based membership
- `backend/organizations/admin.py` - Registered `OrganizationMember` in Django admin
- `backend/organizations/migrations/0002_organizationmember.py` - Schema migration for OrganizationMember
- `backend/gyms/migrations/0014_backfill_organization_members.py` - Data migration to backfill from GymMembership
- `backend/organizations/tests_memberships.py` - Comprehensive tests for OrganizationMember

### Files Modified
- `backend/gyms/serializers.py` - Added `OrganizationMember` creation in `GymRegistrationSerializer.create()`

### OrganizationMember Model
| Field | Type | Description |
|-------|------|-------------|
| `organization` | FK to Organization | The organization this membership belongs to |
| `user` | FK to User | The user who is a member |
| `role` | CharField (TextChoices) | owner, admin, receptionist, trainer, coach, member, consumer |
| `default_location` | FK to Location (nullable) | User's default location |
| `is_active` | BooleanField (default=True) | Whether membership is active |
| `joined_at` | DateTimeField (auto_now_add) | When membership was created |
| `updated_at` | DateTimeField (auto_now) | Last update timestamp |

### Constraints & Indexes
1. **unique_user_per_organization** - UniqueConstraint on (`organization`, `user`)
2. **Index on (user, is_active)** - For fast user lookups
3. **Index on (organization, role, is_active)** - For role-based queries

### Backfill Migration Logic
The `create_organization_members()` function:
- Iterates over all active `GymMembership` records where `gym.organization` exists
- Maps GymMembership roles to OrganizationMember roles
- Creates `OrganizationMember` records with `default_location` set to the org's primary location
- Idempotent - skips existing memberships

### Integration with Registration
When a new user registers a gym via `POST /api/auth/register-gym/`:
1. Creates User and Gym as before
2. Creates Organization and primary Location (M2.1.3)
3. **NEW**: Creates `OrganizationMember` with role="owner" and `default_location` set to primary branch
4. Links `gym.organization` to the new Organization

## M2.2.2 Implementation Details — Active Organization Context Switcher

### Files Created
- `backend/organizations/tenancy.py` - Context resolution & permission class (`resolve_active_organization`, `HasOrganizationAccess`)
- `backend/organizations/tests_context.py` - Tests for context switching and multi-org access

### Files Modified
- `backend/organizations/views.py` - Added `MyOrganizationsView` and updated permission classes
- `backend/organizations/serializers.py` - Added `OrganizationMemberSerializer`
- `backend/organizations/urls.py` - Added `/api/organizations/mine/` endpoint

### Context Resolution (`resolve_active_organization`)
Priority order for resolving organization:
1. **X-Organization-ID header** - Validates `OrganizationMember` exists and is active; raises 403 if unauthorized
2. **Gym OS fallback** - If `HasGymAccess` already set `request.gym`, uses `request.gym.organization`
3. **First active OrganizationMember** - Falls back to user's first active membership (ordered by `joined_at`)

### New API Endpoints
| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| GET | `/api/organizations/mine/` | Any active member | List all user's organizations with roles |
| GET | `/api/organizations/current/` | Owner/Admin | Get current organization (uses context) |
| GET | `/api/organizations/locations/` | Member+ | List locations (uses context) |

### Header-Based Switching
- **X-Organization-ID** - Integer organization ID; validates membership, returns 403 if user not member
- **Backward Compatible** - Omitted header falls back to Gym OS `request.gym.organization` or first active membership
- **Security** - Never falls back to another org if invalid header provided; always 403

### Tests (`tests_context.py`)
1. `test_returns_all_organizations_for_user` - Multi-org user gets both orgs with roles
2. `test_switch_to_org_a` / `test_switch_to_org_b` - Header switching works
3. `test_switch_to_unauthorized_org_returns_403` - Unauthorized org returns 403
4. `test_omit_header_preserves_backward_compat` - No header works for single-gym users
5. `test_locations_switch_with_org_header` - Location endpoint also switches context
6. `test_non_numeric_header_returns_403` - Invalid header format handled

### M2.2.2 Bugfixes — 403 Forbidden Issues Fixed

**Problem:** 9 tests failing with `403 Forbidden` due to:
1. **No GymMembership fallback** - Legacy test fixtures with only `Gym` + `GymMembership` + `Organization` (no `OrganizationMember` rows) were rejected
2. **Restricted `read_roles`** - `OrganizationView` only allowed `OWNER`/`ADMIN` on `GET`, blocking `trainer`/`receptionist` users who switched orgs via `X-Organization-ID`

**Fixes Applied:**

1. **`HasOrganizationAccess` GymMembership Fallback** (`backend/organizations/tenancy.py`):
   - When no `OrganizationMember` exists for the resolved organization, checks for active `GymMembership` on a `Gym` linked to that organization
   - Maps `GymMembership.Role` to `OrganizationMember.Role` using `GYM_TO_ORG_ROLE_MAP`
   - Creates a mock `org_membership` object with effective role for permission checks
   - Preserves backward compatibility for existing Gym OS users

2. **Expanded `read_roles` on `OrganizationView`** (`backend/organizations/views.py`):
   - Changed `read_roles` from `(Role.OWNER, OrganizationMember.Role.ADMIN)` to include `RECEPTIONIST`, `TRAINER`, `COACH`, `MEMBER`
   - This allows users with `trainer`/`receptionist` roles (from `X-Organization-ID` switch) to `GET /api/organizations/current/`
   - `write_roles` remains `(Role.OWNER, OrganizationMember.Role.ADMIN)` for `PATCH` protection

## M2.2.3 Implementation Details — Member User Link & Self-Service Claim

### Files Created
- `backend/members/models.py` - Added `user` FK to Member with partial UniqueConstraint
- `backend/members/migrations/0002_member_user.py` - Migration for user FK and constraint
- `backend/members/serializers.py` - Added `MemberClaimSerializer` for claim endpoint
- `backend/members/tests_user_link.py` - Comprehensive tests for claim and my-profiles

### Files Modified
- `backend/members/models.py` - Added `user` FK to Member model
- `backend/members/serializers.py` - Added `MemberClaimSerializer` and `MemberProfileSerializer`
- `backend/members/views.py` - Added `claim` and `my_profiles` actions to MemberViewSet

### Model Changes
| Field | Type | Description |
|-------|------|-------------|
| `user` | FK to User (nullable) | Links Member to global User for self-service claim |
| `UniqueConstraint` | Partial | `unique_linked_user_per_gym` on (`gym`, `user`) where `user__isnull=False` |

### API Endpoints

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| POST | `/api/members/claim/` | Authenticated | Claim member profile via `public_token` |
| GET | `/api/members/my-profiles/` | Authenticated | List all linked member profiles across gyms |

### Claim Endpoint Logic (`POST /api/members/claim/`)
1. Validates `public_token` belongs to active Member
2. Returns 404 if token invalid/expired
3. Returns 400/409 if Member already linked to different user
4. Returns 400 if user already has another Member linked in same gym
5. Links `member.user = request.user`
6. Creates/updates `OrganizationMember` with role="member" (never downgrades existing owner/admin/trainer/receptionist)

### My Profiles Endpoint (`GET /api/members/my-profiles/`)
Returns all active Member profiles linked to authenticated user across all gyms with:
- `id`, `member_code`, `full_name`, `gym_name`
- `organization_id`, `organization_name`
- `cp_balance`, `qr_token`, `public_token`, `is_active`
- `active_subscription` summary (plan, dates, days_left, status)

### Tests (`tests_user_link.py`)
1. `test_member_without_user_works` - Walk-in members with user=None work
2. `test_member_with_user_link` - Member can be linked to user
3. `test_unique_linked_user_per_gym` - Constraint prevents duplicate links per gym
4. `test_same_user_different_gyms_allowed` - User can link to members in different gyms
5. `test_claim_success` - Authenticated user claims profile via public_token
6. `test_claim_invalid_token` - Invalid token returns 400
7. `test_claim_already_linked_to_other_user` - Already claimed returns 400/409
8. `test_claim_user_already_linked_in_same_gym` - Duplicate link in gym rejected
9. `test_claim_preserves_higher_role` - Owner/trainer role not downgraded to "member"
10. `test_my_profiles_returns_linked_members` - Returns all linked active members
11. `test_my_profiles_excludes_other_users_members` - Only returns user's own members
11. `test_walk_in_member_works` - Walk-in members (user=None) work normally
12. `test_walk_in_member_checkin_works` - QR/RFID check-in still works for walk-ins

### M2.2.4 Implementation Details — OrganizationSwitcher UI & X-Organization-ID Headers

### Files Created
- `frontend/src/components/OrganizationSwitcher.jsx` - Dark-themed dropdown with role badges, auto-hides for single-org users

### Files Modified
- `frontend/src/api.js` - Added `getActiveOrganizationId()`, `setActiveOrganizationId()`, `fetchMyOrganizations()`, auto-attaches `X-Organization-ID` header on authenticated requests, clears on 403 invalid-org
- `frontend/src/components/TopBar.jsx` - Integrated `OrganizationSwitcher` in navbar

### Behavior
- **Multi-org users (2+ orgs):** Dropdown shows active org name + role badge (`Owner`, `Admin`, `Trainer`, `Member`, etc.), allows switching, updates `localStorage`, reloads page to refresh org-scoped state
- **Single-org users:** Dropdown completely hidden (zero extra clicks), existing navbar unchanged
- **Header:** `X-Organization-ID` automatically sent on all authenticated API calls when `activeOrganizationId` is set
- **Error handling:** On 403 with "invalid-org" detail, `activeOrganizationId` cleared from localStorage

### M3.1.1 Implementation Details — Sport Catalog & OrganizationSport Tagging

### Files Created
- `backend/sports/__init__.py` - App package
- `backend/sports/apps.py` - Django app config
- `backend/sports/models.py` - `Sport` and `OrganizationSport` models
- `backend/sports/admin.py` - Django admin registration
- `backend/sports/serializers.py` - `SportSerializer`, `OrganizationSportSerializer`
- `backend/sports/views.py` - `SportViewSet` (public read-only), `OrganizationSportViewSet` (org admin CRUD)
- `backend/sports/tenancy.py` - `HasOrganizationAccess` permission with URL kwargs, header, and fallback resolution
- `backend/sports/urls.py` - Routes for `/api/sports/` and `/api/organizations/<org_id>/sports/`
- `backend/sports/migrations/0001_initial.py` - Schema migration
- `backend/sports/migrations/0002_seed_default_sports.py` - Data migration seeding 8 VYRON sports
- `backend/sports/tests.py` - 17 tests (catalog, org assignment, permissions, duplicates, serializer)

### Files Modified
- `backend/config/settings.py` - Added `"sports"` to `INSTALLED_APPS`
- `backend/config/urls.py` - Added `path("api/", include("sports.urls"))`
- `backend/organizations/serializers.py` - Added `sports` SerializerMethodField to `OrganizationSerializer`

### Models
| Model | Key Fields |
|-------|------------|
| `Sport` | `name`, `slug` (unique), `category` (7 choices), `icon` (Lucide key), `is_active`, `display_order` |
| `OrganizationSport` | `organization` FK, `sport` FK (PROTECT), `is_primary`, `notes`, `UniqueConstraint(org, sport)` |

### API Endpoints

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| GET | `/api/sports/` | AllowAny | Public catalog, ordered by display_order, name |
| GET | `/api/organizations/<org_id>/sports/` | Org member+ | List org's tagged sports |
| POST | `/api/organizations/<org_id>/sports/` | Owner/Admin | Attach sport to org |
| DELETE | `/api/organizations/<org_id>/sports/<id>/` | Owner/Admin | Detach sport from org |

### Seeded Sports (Migration 0002)
1. **Gym & Strength** (`strength_fitness`, `dumbbell`, order 10)
2. **CrossFit & Functional** (`strength_fitness`, `dumbbell`, order 20)
3. **MMA & Boxing** (`combat_mma`, `boxing-glove`, order 30)
4. **Yoga & Mobility** (`mind_body`, `leaf`, order 40)
5. **Swimming** (`aquatics`, `droplet`, order 50)
6. **Badminton** (`court_racquet`, `tennis`, order 60)
7. **Turf & Cricket** (`turf_field`, `soccer`, order 70)
8. **Cardio & Cycling** (`strength_fitness`, `bike`, order 80)

### Tests (`tests.py` — 17 passing)
- **SportModelTest**: creation, unique slug, ordering
- **OrganizationSportModelTest**: creation, unique per org, same sport different orgs allowed
- **SportCatalogAPITest**: unauthenticated list, ordering
- **OrganizationSportAPITest**: owner/admin assign, member read-only, other-org 403, duplicate 400, owner remove, member read, unauthenticated 403
- **OrganizationSerializerTest**: sports included in serializer, primary first

### M3.1.2 Implementation Details — OrganizationProfile, Amenities & Operating Hours

### Files Created
- `backend/organizations/models.py` - Added `OrganizationProfile`, `Amenity`, `OperatingHours` models
- `backend/organizations/serializers.py` - Added `OrganizationProfileSerializer`, `PublicOrganizationSerializer`, `AmenitySerializer`, `OperatingHoursSerializer`
- `backend/organizations/views.py` - Added `PublicOrganizationViewSet`, `ProfileManagementView`
- `backend/organizations/urls.py` - Added routes for `/api/organizations/<slug>/`, `/api/organizations/current/profile/`
- `backend/organizations/migrations/0003_organizationprofile_amenity_operatinghours.py` - Schema migration
- `backend/organizations/migrations/0004_seed_default_amenities.py` - Data migration seeding default amenities
- `backend/organizations/tests_profile.py` - Tests for profile, amenities, operating hours

### Files Modified
- `backend/organizations/models.py` - Added new models

### Models
| Model | Key Fields |
|-------|------------|
| `OrganizationProfile` | `organization` (OneToOne), `description`, `website`, `instagram`, `photos` (JSONArray), `amenities` (M2M Amenity), `cover_image`, `verified_at`, `is_published` |
| `Amenity` | `name`, `slug` (unique), `category` (choices: parking, locker_rooms, showers, wifi, ac, cafe, physio, shop, pool, sauna, court_lighting, turf_quality), `icon` (Lucide key), `is_active` |
| `OperatingHours` | `location` FK, `day_of_week` (0-6), `open_time`, `close_time`, `is_closed`, `UniqueConstraint(location, day_of_week)` |

### API Endpoints

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| GET | `/api/organizations/<slug>/` | AllowAny | Public organization profile with sports, amenities, locations, hours |
| GET | `/api/organizations/current/profile/` | Owner/Admin | Get own organization profile for editing |
| PATCH | `/api/organizations/current/profile/` | Owner/Admin | Update own organization profile |
| GET | `/api/amenities/` | AllowAny | Public amenity catalog |

### Seeded Amenities (Migration 0004)
Parking, Locker Rooms, Showers, WiFi, Air Conditioning, Cafe/Juice Bar, Physiotherapy, Pro Shop, Swimming Pool, Sauna/Steam, Court Lighting, Premium Turf

### Tests (`tests_profile.py` — passing)
- OrganizationProfile creation, update, publish
- Public profile read (anonymous), tenant isolation
- Amenity CRUD, category filtering
- OperatingHours per-location, day uniqueness constraint
- Owner/admin write, member/anonymous read-only

### M3.1.3 Implementation Details — Public Discovery API & Frontend Explore Page

### Files Created
- `backend/organizations/views.py` - Added `DiscoverViewSet` with `list()` and `retrieve()` actions
- `backend/organizations/serializers.py` - Added `DiscoverOrganizationSerializer`, `DiscoverDetailSerializer`
- `backend/organizations/urls.py` - Added routes for `/api/discover/`, `/api/discover/<slug>/`
- `frontend/src/pages/Explore.jsx` - Full directory page with search, filters, grid
- `frontend/src/components/ExploreFilters.jsx` - Sport multi-select, location autocomplete, budget slider
- `frontend/src/components/OrgCard.jsx` - Organization card for grid view

### Files Modified
- `frontend/src/api.js` - Added `discoverOrganizations()`, `discoverOrganizationDetail()` methods
- `frontend/src/App.jsx` - Added `/explore` route

### API Endpoints

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| GET | `/api/discover/` | AllowAny | Paginated, filterable org list (sport, location, budget, org_type) |
| GET | `/api/discover/<slug>/` | AllowAny | Detailed public profile with photos, amenities, hours, sports, reviews |

### Query Parameters (`/api/discover/`)
- `sport` — sport slug(s), comma-separated
- `location` — city/area text search
- `lat`, `lng`, `radius_km` — geo-radius search
- `org_type` — gym, club, academy, facility, studio, coach
- `min_price`, `max_price` — budget filter (based on entry-level plan)
- `amenity` — amenity slug(s)
- `page`, `page_size` — pagination

### Frontend `/explore` Page
- **Search bar** — location autocomplete (Google Places or simple text)
- **Sport filter** — multi-select chips from `/api/sports/` catalog
- **Budget slider** — min/max monthly price
- **Amenity filter** — checkbox group from `/api/amenities/`
- **Grid view** — OrgCard with cover image, sport badges, primary location, starting price, CTA
- **Infinite scroll** — pagination via `/api/discover/`
- **Dark emerald/slate theme** — consistent with VYRON aesthetic

### Tests
- Discover API: anonymous access, sport filter, location filter, geo-radius, pagination, tenant isolation
- Frontend: Explore page renders, filters update URL/query, OrgCard displays correctly
