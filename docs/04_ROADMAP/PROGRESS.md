# VYRON Development Progress Tracker

**Last Updated:** 2026-12-16  
**Active Phase:** Phase 2 — Universal Organization & Multi-Org Identity

## Completed
- [x] Verified Gym OS Baseline (`vyron-gym-saas`)
- [x] Phase 0: Full codebase audit & VYRON Blueprint v1.0 documentation
- [x] Phase 1 (Track A): Live Gym Pilot Hardening

## Active / Upcoming
- [x] **M2.1.3:** Organization & Location CRUD APIs + tests (Completed)
- [ ] **M2.2:** Multi-Organization User Identity (`OrganizationMember`)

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
