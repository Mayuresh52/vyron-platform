# VYRON Development Progress Tracker

**Last Updated:** 2026-12-16  
**Active Phase:** Phase 2 — Universal Organization & Multi-Org Identity

## Completed
- [x] Verified Gym OS Baseline (`vyron-gym-saas`)
- [x] Phase 0: Full codebase audit & VYRON Blueprint v1.0 documentation
- [x] Phase 1 (Track A): Live Gym Pilot Hardening

## Active / Upcoming
- [x] **M2.1.2:** Backfill data migration & auto-provisioning on registration (In Progress)
- [ ] **M2.1.3:** Organization & Location CRUD APIs + tests
- [ ] **M2.2:** Multi-Organization User Identity (`OrganizationMember`)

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
