# VYRON Architecture Decision Records (ADRs)

## ADR-001: Backward-Compatible Evolution from `Gym` to Universal `Organization` (Approved)
- Keep `gyms.Gym` and all existing `TenantOwnedModel` foreign keys untouched.
- Introduce `organizations.Organization` and `organizations.Location`, linked 1:1 via `Gym.organization`.
- Introduce `OrganizationMember` without single-active-org constraints and resolve active context via `X-Organization-ID` header (falling back to active `GymMembership`).
- Link `members.Member` to `accounts.User` via a nullable `user` FK.

## ADR-002: Modular Monolith Architecture (Approved)
- Build VYRON as a single Django + DRF modular monolith on PostgreSQL rather than microservices.

## ADR-003: PostgreSQL Exclusion Constraints for Bookings (Proposed - Phase 5)
- Enforce `ExclusionConstraint` on `(resource, tstzrange(start_time, end_time))` with `select_for_update()` inside `transaction.atomic()`.

## ADR-004: Organization-Scoped vs. Platform-Wide CP Ledger (Proposed - Phase 8)
- Separate `ORG_SPECIFIC` CP balances from `PLATFORM_WIDE` VYRON CP to prevent cross-business liability disputes.
