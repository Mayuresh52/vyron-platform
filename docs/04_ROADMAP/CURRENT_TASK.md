# Current Active Task

- **TASK ID:** M2.1.2
- **PHASE:** Phase 2: Core Domain Expansion
- **ASSIGNED ROLES:** Backend Engineer & System Architect
- **STATUS:** Ready to Execute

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
- `docs/04_ROADMAP/PROGRESS.md`
- `docs/04_ROADMAP/CURRENT_TASK.md`

## Files Prohibited From Changing
- `frontend/**`
- `backend/gyms/models.py` (schema complete)
- `backend/config/settings.py` (already configured)
- `backend/accounts/**`, `backend/members/**`, `backend/memberships/**`, `backend/payments/**`, `backend/attendance/**`, `backend/loyalty/**`

## Acceptance Criteria
- [ ] Data migration script created that:
  - Creates an Organization for each existing Gym
  - Creates a primary Location for each Organization
  - Links Gym.organization to the corresponding Organization
- [ ] Migration is reversible
- [ ] All existing Gym OS functionality remains intact
- [ ] No data loss for existing Gym records
- [ ] Tests written to verify the migration