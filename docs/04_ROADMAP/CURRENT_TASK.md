# Current Active Task

- **TASK ID:** M2.1.2
- **PHASE:** Phase 2: Core Domain Expansion
- **ASSIGNED ROLES:** Backend Engineer & System Architect
- **STATUS:** In Progress

## Objective
Create a data migration (Backfill) that links existing Gym records to newly created Organizations and primary Locations.

## Background
Chunk M2.1.1 (Organization & Location models) has been completed. The schema now supports:
- Organizations with multiple locations
- OneToOne link from Gym to Organization (nullable for backward compatibility)
- Unique constraint on primary location per organization

## Files Allowed to Create / Change
- `backend/organizations/migrations/` (new migrations)
- `backend/gyms/migrations/` (new migrations)
- `backend/organizations/models.py` (if needed for additional management methods)
- `backend/gyms/serializers.py` (for registration provisioning)
- `docs/04_ROADMAP/PROGRESS.md`
- `docs/04_ROADMAP/CURRENT_TASK.md`

## Files Prohibited From Changing
- `frontend/**`
- `backend/gyms/models.py` (schema complete)
- `backend/config/settings.py` (already configured)
- `backend/accounts/**`, `backend/members/**`, `backend/memberships/**`, `backend/payments/**`, `backend/attendance/**`, `backend/loyalty/**`

## Acceptance Criteria
- [x] Data migration script created that:
  - Creates an Organization for each existing Gym
  - Creates a primary Location for each Organization
  - Links Gym.organization to the corresponding Organization
- [x] Migration is reversible
- [x] All existing Gym OS functionality remains intact
- [x] No data loss for existing Gym records
- [x] Tests written to verify the migration

## Implementation Details

### Files Created
- `backend/gyms/migrations/0013_backfill_gym_organizations.py` - Backfill migration
- `backend/organizations/tests_backfill.py` - Tests for backfill and registration

### Files Modified
- `backend/gyms/serializers.py` - Added Organization and Location creation in GymRegistrationSerializer.create()