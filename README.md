# Gym SaaS

Multi-tenant gym management platform. Django REST backend, React frontend, PostgreSQL.

## Requirements

Python 3.14, Node 24, PostgreSQL 19 (older versions will likely work).

## Backend setup (Windows)

```
cd backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
copy .env.example .env      (then edit .env with real values)
python manage.py migrate
python manage.py runserver
```

Create the database and user once, in psql as the admin:

```
CREATE DATABASE gym_saas;
CREATE USER gym_saas_user WITH PASSWORD '...';
ALTER DATABASE gym_saas OWNER TO gym_saas_user;
ALTER USER gym_saas_user CREATEDB;   -- needed for running tests
```

## Frontend setup

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 (use `localhost`, not `127.0.0.1`). Vite proxies `/api`
to Django on port 8000.

## Tests

```
cd backend
.venv\Scripts\python.exe manage.py test
```

## Layout

- `backend/accounts` custom User (email login)
- `backend/gyms` Gym, GymSettings, GymMembership (roles) and the tenant toolkit (`tenancy.py`)
- `backend/memberships` plans and subscriptions
- `backend/members`, `payments`, `attendance`, `member_imports`
- `frontend/src` pages, shared components and the API helper

## Rules that must never be broken

1. Every gym-owned model inherits `TenantOwnedModel`.
2. Every gym-owned API inherits `TenantModelViewSet`. The gym always comes from the
   logged-in user's membership, never from the request.
3. Foreign keys sent by clients use `GymScopedPrimaryKeyField`.
4. Every new endpoint gets a test proving Gym A cannot touch Gym B's data.
5. Payments are append-only: void, never edit or delete.