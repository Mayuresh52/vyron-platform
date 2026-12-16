# VYRON Multi-Tenancy & Identity Architecture

## 1. Current Verified Baseline
- `accounts.User`: Custom `AbstractBaseUser` (`email` login) with zero tenant columns.
- `gyms.GymMembership`: Currently enforces `one_active_gym_per_user` (`UniqueConstraint(fields=["user"], condition=Q(is_active=True))`).
- `gyms.tenancy.TenantOwnedModel`: Abstract base class with `gym = ForeignKey("gyms.Gym", on_delete=models.PROTECT)`.
- `gyms.tenancy.HasGymAccess`: Resolves `request.membership` and `request.gym` strictly from server-side DB records; ignores client-supplied tenant IDs.
- `gyms.access`: 9 owner-editable RBAC switches stored as sparse JSON diffs on `Gym.role_permissions`, with `TRAINER_LOCKED` blocking money access.

## 2. Target VYRON Evolution (Phase 2)
- Keep `gyms.Gym` and existing `TenantOwnedModel` foreign keys untouched.
- Introduce `Organization` + `Location` (`M2.1`) and `OrganizationMember` (`M2.2`) supporting multiple active organizations per `User`.
- Resolve active organization context via validated `X-Organization-ID` header with fallback to the user's single active `GymMembership`.
