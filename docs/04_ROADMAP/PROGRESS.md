# VYRON Development Progress Tracker

**Last Updated:** 2026-12-16  
**Active Phase:** Phase 2 — Universal Organization & Multi-Org Identity

## Completed
- [x] Verified Gym OS Baseline (`vyron-gym-saas`)
- [x] Phase 0: Full codebase audit & VYRON Blueprint v1.0 documentation
- [x] Phase 1 (Track A): Live Gym Pilot Hardening

## Active / Upcoming
- [x] **M2.2.1:** OrganizationMember Multi-Org Identity Model & Backfill (Completed)
- [x] **M2.2.2:** Active Organization Context Switcher & Multi-Org Access (Completed)
- [ ] **M2.3:** Consumer Platform - Discovery & Search APIs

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
