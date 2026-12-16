# VYRON System Architecture

- **Architecture Pattern:** Modular Monolith (Django + DRF + PostgreSQL + React + Vite + Tailwind CSS).
- **Split-Origin Auth & CSRF:** Frontend (`*.workers.dev`) communicates with Backend (`*.onrender.com`) using `credentials: "include"`, `SameSite=None; Secure` cookies, and in-memory `X-CSRFToken` from `/api/auth/csrf/`.
- **Tenant Hierarchy:** `accounts.User` (Global Identity) <-> `organizations.OrganizationMember` <-> `organizations.Organization` (`GYM`, `CLUB`, `ACADEMY`, `FACILITY`, `STUDIO`, `COACH`) -> `organizations.Location` -> `facilities.Facility` -> `facilities.Resource`.
- **Legacy Bridge:** `gyms.Gym` links 1:1 to `organizations.Organization` (`Gym.organization`) so all existing `TenantOwnedModel` tables remain intact.
