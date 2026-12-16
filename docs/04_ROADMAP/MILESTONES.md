# VYRON Detailed Engineering Milestones

- **M0.1 & M0.2:** Docs Foundation & Baseline Codebase Audit (Completed)
- **M2.1.1:** `organizations` app (`Organization`, `Location`) + backward-compatible `Gym.organization` 1:1 link (In Progress)
- **M2.1.2:** Data migration linking existing `Gym` rows to `Organization` & primary `Location` + auto-provisioning on gym registration
- **M2.1.3:** Organization & Location management APIs + cross-tenant isolation tests
- **M2.2.1:** `OrganizationMember` model supporting multiple organizations per `User`
- **M2.2.2:** Active organization context resolution (`X-Organization-ID` header + Gym OS fallback)
- **M2.2.3:** Link `members.Member` to global `accounts.User` via nullable FK
- **M3.1–M3.2:** `Sport` taxonomy & Public Organization Profiles (`/org/:slug`)
- **M4.1:** Consumer Discovery API & UI (`/explore`)
- **M5.1–M5.3:** `Facility`, `Resource`, `OperatingSchedule`, `PricingRule`, and PostgreSQL `ExclusionConstraint` `Booking` engine
- **M6.1–M6.2:** Gateway-agnostic `PaymentIntent`, webhooks, and split settlements
- **M7.1–M7.2:** Unified `Offering`, Academy OS, and Coach OS
- **M8.1:** Scoped CP Loyalty v2
- **M9.1–M9.3:** VYRON Store (`Seller`, `Product`, `ClubCollection`, `Order`)
- **M10.1–M10.3:** Events/Tournaments, Player Discovery, and Global Scale
