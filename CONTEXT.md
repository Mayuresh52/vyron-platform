# Gym SaaS — Project Handoff for the Next LLM

*Snapshot of gym-saas, last updated 5 Dec 2026. Give this whole file to the LLM at the start of a new chat, together with the code if possible.*

---

## 0. Read this first (60-second summary)

- **What it is:** a multi-tenant gym management web app for gyms in India. Django + DRF backend, React + Vite + Tailwind frontend, PostgreSQL.
- **State:** all five original milestones are done. A polish round is in progress: new theme, dashboard, pending dues, Payments page, WhatsApp reminder links, and (new in this round) a **top bar with a live notifications bell and profile menu** and a **search endpoint**.
- **The owner is a complete beginner** who copies and pastes what you give them. Small steps, exact Windows commands, exact file paths, tell them what they should see. Edits only, not full files, except for brand-new files.
- **Immediate next action:** finish the **search box** in the top bar (step 4 of 4, see section 11). Before that, run the verify checklist in section 1.

### Verify first (do these in order, in the first reply)

1. From the project root `C:\Users\mayur\gym-saas`, run `git status`. Commit anything left over (one feature per commit, see section 2 for the folder/path trap).
2. From `backend`, run `python manage.py test reports`. Expected: **Ran 67 tests ... OK** (54 before this round, +7 alerts tests, +6 search tests). If it says 61, the search endpoint (step 3) was not applied yet. If anything is red, fix it before building more.
3. Then run the full suite once: `python manage.py test` (about 5 minutes).

---

## 1. Where the project really stands

| Milestone | Status | Evidence |
|---|---|---|
| 1. Project foundation | Done | Git, Django 6.1 + DRF, PostgreSQL, `.env`, React 19 + Vite + Tailwind 4 |
| 2. Authentication and multi-tenancy | Done | Email-login `User`, gym registration, sessions, roles, tenant toolkit, login Role check |
| 3. Core gym operations | Done | Members, plans, subscriptions, payments (void-only), attendance, register/renew, CSV/XLSX import |
| 4. Staff and trainer experiences | Done | Invitations, direct staff creation + password reset, trainer assignments (`trainers`), workout plans (`workouts`) |
| 5. Dashboard and reports | Done | `reports` app and a role-based, redesigned `Dashboard.jsx` |
| Polish round | In progress | See below |

### Polish round: what is done

- New dark theme, sidebar with icons, clickable dashboard cards, plan detail page.
- **Pending dues:** `reports/dues/` and `reports/recent-payments/`, the **Payments page** (`/payments`), a dashboard **Pending dues** card and list, a **Collect** button that opens the member's pay form pre-filled, and one-click **WhatsApp reminder** icons.
- **Top bar** (`components/TopBar.jsx`, new): live **notifications bell** (owner and receptionist) and a **profile menu** (name, email, role, Log out). Shown on every page, desktop and mobile. Trainers get the profile menu but no bell.
- **Alerts endpoint** `reports/alerts/` (feeds the bell) with 7 tests.
- **Search endpoint** `reports/search/` with 6 tests. *Code was given to the owner in the last chat; confirm it is applied and green (verify step 2).*
- Fixed during this round: Payments page rendered with no sidebar (route was outside the Layout route group), blank screen from a missing `Wallet` import in `Layout.jsx`, the "₹19,000.00" number overflowing the dashboard Pending dues card.

### Polish round: what is NOT done

See section 11 (ordered to-do list) and section 12 (known gaps).

---

## 2. How to work with the owner

- The owner describes themselves as a **complete beginner who does not know any programming language**.
- Explain every step in plain words. Give exact commands and exact file paths. Say what they should see when it works, and what to paste back if it fails.
- Small steps, then ask them to run it and report. **Ask for the files you need instead of guessing.** They want low token usage and have asked for **only the edits** (find this, replace with that) rather than full files. New files are given in full. For big files they sometimes ask for the full file.
- They work on **Windows** (PowerShell/cmd). Give Windows commands.
- **Git folder trap (happened twice):** they often have a terminal open in `C:\Users\mayur\gym-saas\backend`. From there `git add backend/reports` matches nothing and the commit says "no changes added to commit". Always say which folder the command is for, or give both forms: from `backend` use `git add reports` or `git add ../frontend/src/components`; from the project root use `git add backend/reports frontend/src`. Also remind them to run `git add` before `git commit`. The Git branch is `master`.
- They paste screenshots and whole files readily. Screenshots of the browser plus the F12 Console error are the fastest way to debug a blank page.
- They like seeing a **preview** of a feature before it is built (an inline mockup worked well for the search bar).
- Never ask them to paste `backend/.env`.
- **Use only `C:\Users\mayur\gym-saas`.** An old copy existed at `D:\gym-saas` (older code). It caused a confusing "no access" bug when the server ran from `D:`. Rename or ignore it.
- Past slips to avoid: `memberships` and `reports` both have `views.py`, `urls.py`, `tests.py`. Always name the full path (for example `backend\reports\views.py`). Remind them to restart `runserver` after crashes and `npm run dev` after installing packages.
- When an old test fails because a rule was changed on purpose, say so and give the one-line test fix. When it is a real bug, fix the code.
- Their subscription to the AI tool ran out once mid-work, so keep each reply self-contained and put the current step number in it.

---

## 3. The product

A multi-tenant SaaS for gyms in India (INR, `Asia/Kolkata`, DD-MM-YYYY by default; nothing hard-coded to India except `format.js` currency and the WhatsApp +91 rule). One **Gym** is one tenant. The owner registers the gym, adds plans, members, payments and attendance, and creates **receptionists** and **trainers** (invitation link, or directly with a login ID and password). Most daily use is by the receptionist at the front desk. Gym members are **not** login users, just records.

---

## 4. Tech stack

- **Backend:** Python 3.14, Django 6.1.3, Django REST Framework 3.18.3, psycopg 3 (PostgreSQL), python-dotenv, openpyxl.
- **Frontend:** React 19, react-router-dom 7, Vite 8, Tailwind CSS 4, lucide-react (icons), `@fontsource-variable/inter` (font), oxlint.
- **Theme:** slate-blue + emerald. Colors are redefined in `frontend/src/index.css` (`@theme` block overrides the `slate-*` colors; page `#0b1120`, sidebar `#101827`, cards `#151f30`, borders `#253349`). The class `bg-slate-800/50` is globally restyled as the **card** (solid, 16px radius, subtle border, hover lift on clickable cards; `lift` class adds the hover effect). `.skeleton` is the loading shimmer. `index.css` must start with `@import "tailwindcss";` (if it is lost, the whole app turns plain).
- **Auth:** Django session cookies plus CSRF. No JWT. `api.js` fetches `/api/auth/csrf/` first and sends `X-CSRFToken` on every non-GET request.
- **Database:** PostgreSQL (`gym_saas`). `db.sqlite3` is empty and unused.
- **Email:** console backend only. The invite link is printed in the backend terminal in `DEBUG`. Copying the link from the email text can corrupt the token (`=3D`), so use the plain DEBUG line.

---

## 5. Running it (Windows)

```
cd C:\Users\mayur\gym-saas\backend
.venv\Scripts\activate.bat
python manage.py migrate
python manage.py runserver
```

Frontend, second terminal: `cd C:\Users\mayur\gym-saas\frontend`, `npm install`, `npm run dev`, open `http://localhost:5173` (use `localhost`). The Vite dev server proxies `/api` to Django.

Tests: run from `backend`: `python manage.py test` (about 5 minutes) or one app: `python manage.py test reports`. The database user needs `CREATEDB`.

`git status` can show files modified because of CRLF/LF noise; `git diff --ignore-cr-at-eol` shows real changes. Use `git --no-pager diff ...` to avoid the pager (press `q` to leave it).

---

## 6. The rules that must never be broken

1. Every gym-owned model inherits `TenantOwnedModel` (`gym` FK with `PROTECT`).
2. Every gym-owned API inherits `TenantModelViewSet`. The gym always comes from the logged-in user's active `GymMembership`, **never from the request body or URL**.
3. Foreign keys sent by clients use `GymScopedPrimaryKeyField` (`gyms/fields.py`).
4. Every new endpoint gets a test proving Gym A cannot touch Gym B's data.
5. Payments are append-only: **void, never edit or delete.**

### How tenancy works (`backend/gyms/tenancy.py`)

- `HasGymAccess` finds the user's one active membership in an active gym, checks the role against the view's `read_roles` (safe methods) or `write_roles`, then sets `request.membership` and `request.gym`. Its single message "You do not have access to this gym." covers every denial (not logged in, no membership, inactive gym, role not allowed).
- `TenantModelViewSet.get_queryset()` filters by `request.gym`; `perform_create` stamps the gym.
- A database rule allows **only one active gym per user** (`one_active_gym_per_user`).
- `gym_today(gym)` (`gyms/timeutils.py`) is today's date in the gym's timezone. Use it, never `date.today()`. For "created today" on a datetime field, build the day start with `ZoneInfo(gym.settings.timezone)` (see `AlertsView`).
- `date_param(request, name)` (`gyms/params.py`) reads `?name=YYYY-MM-DD`; bad dates are 400.
- Report views in `backend/reports/views.py` are plain `APIView`s with `permission_classes = [HasGymAccess]`, `read_roles = (...)`, and filter by `request.gym` by hand. `int_param(request, name, default, low, high)` validates numeric query params. Copy the shape of an existing report view for new ones.

---

## 7. Backend apps

| App | Purpose | Key models |
|---|---|---|
| `config` | Settings, root URLs (all under `/api/`) | none |
| `accounts` | Custom `User` (email login), session endpoints, login with optional role check | `User` |
| `gyms` | Gym, settings, roles, tenant toolkit, gym registration | `Gym`, `GymSettings`, `GymMembership` |
| `memberships` | Plans and purchased subscriptions | `MembershipPlan`, `MemberSubscription` |
| `members` | Members, atomic register/renew, phone cleaning | `Member` |
| `payments` | Append-only money records | `Payment` |
| `attendance` | Daily check-in with rules | `Attendance` |
| `member_imports` | CSV/XLSX bulk import | `MemberImport` |
| `staff` | Invitations, direct staff creation, staff management (`direct.py`) | `Invitation` |
| `trainers` | Trainer-to-member assignment, history kept | `TrainerAssignment` |
| `workouts` | Workout templates and per-member copies | `WorkoutPlan`, `WorkoutPlanItem`, `MemberWorkoutPlan` |
| `reports` | Read-only report endpoints, no tables | none |
| `notifications` | Owner inbox, created by the server | `Notification` |

Field names you can rely on (seen in code): `MemberSubscription`: `gym, member, plan, plan_name, price, is_cancelled, start_date, end_date`, method `status_on(today)`. `Payment`: `gym, member, subscription (nullable), amount, method (cash/upi/bank_transfer), paid_on, reference, is_void`. `Member`: `gym, full_name, phone, is_active, created_at`. `MembershipPlan`: `gym, name, duration_days, price, is_active, created_at`. `Attendance`: `gym, member, date`.

Design details:

- **Subscription status is computed from dates** (`status_on(today)`: cancelled, upcoming, active, expired). `end_date` inclusive. Plan name and price are copied at purchase. Renewals start the day after the latest running or upcoming subscription ends. Overlaps rejected.
- **Payments:** `amount > 0`, not in the future, voiding needs a reason and is owner-only. **Revenue excludes void rows.**
- **Pending dues:** due = subscription price minus the sum of **non-void payments linked to that subscription**. Cancelled subscriptions are ignored. Payments saved as "Not linked to a plan" never reduce a due (the Pay form says so). Registration and renewal link payments automatically. The dues report returns one row per member (all their unpaid plans summed; the newest unpaid plan names the row).
- **Attendance:** one check-in per member per gym-local day; staff may override when there is no active plan.
- **Registration and renewal** create member, subscription and optional payment in one transaction.
- **Import:** preview then confirm, owner-only, previews expire after 24 hours.
- **Invitations:** random token, only the SHA-256 hash stored, valid 72 hours, one pending invite per email, one active gym per person.
- **Direct staff creation** (`staff/direct.py`): owner creates a receptionist or trainer with login ID (must look like an email, need not be a real inbox), name, password, role. Roles limited to receptionist and trainer, login IDs unique across all gyms, Django password validators apply. Owner can reset a staff password (also logs that person out).
- **Login Role check:** `auth/login/` accepts an optional `role`. If sent, it is compared with the real role from the database before the session is created. Any mismatch (or wrong password) gives one message: "Wrong login ID, password or role." It is a safety check, not a permission. The Login page has a required Role dropdown. **This is also why there is no "role switcher" in the UI: the role comes from the login and must not be changeable on screen.**
- **Trainers:** one active trainer per member (partial unique constraint). Unassign sets `is_active=False` and `unassigned_at`. **Trainers see only members currently assigned to them** (members list, assignments, member workout plans).
- **Workout plans:** templates are gym-wide; owner and trainers write, receptionist read-only. Assigning copies exercises onto `MemberWorkoutPlan` as a JSON snapshot. One active plan per member: the view ends the old one first, so `MemberWorkoutPlanSerializer` sets `validators = []` (the DB constraint remains). A trainer can assign only to his own members.
- **Plans:** never deleted (DELETE returns 405). **Owner and receptionist can add and edit plans.** A receptionist's create or edit (and activate/deactivate) creates a `Notification` for the owner in the same transaction, describing what changed. Edits that change nothing, and owner edits, create no notification.
- **Reports:** "new this month" uses the gym timezone. A member whose only subscription was cancelled counts as "expired". Member groups (running, upcoming only, expired, never subscribed) add up to non-deactivated members.
- **Alerts (`reports/alerts/`, new):** computed live, nothing stored. Only each active member's **newest** non-cancelled plan counts. `expired` = newest plan ended **yesterday** (so it is expired as of today); `expiring` = newest plan ends in **3 to 5 days**; `payment` = non-void payments dated today (latest 10); `new_member` = members created today in the gym's timezone (latest 10). Each item has a stable `id` such as `expired-<member>-<end_date>`, `expiring-...`, `payment-<id>`, `new-<id>`, which the frontend uses to remember what was read. Expired and expiring items are sorted by end date.
- **Search (`reports/search/?q=`, new):** `q` must be at least 2 characters (shorter returns empty lists), capped at 50 characters. Members by name or phone (`icontains`, active first, max 6), plans by name (max 5). Owner and receptionist only (trainers get 403, so trainers do not get a search box).

---

## 8. API map (all under `/api/`)

| Endpoint | Who can use it |
|---|---|
| `auth/csrf/`, `auth/login/` (optional `role`), `auth/logout/`, `auth/me/` | anyone / logged in |
| `auth/register-gym/` | public |
| `plans/` (list, create, retrieve, patch; no delete) | read: owner, receptionist. write: owner, receptionist (owner is notified of receptionist changes) |
| `subscriptions/` (list, create, `/{id}/cancel/`) | read and create: owner, receptionist. cancel: owner |
| `members/` (list, create, retrieve, patch; search; `is_active`) | read: owner, receptionist, trainer (assigned only). write: owner, receptionist |
| `members/register/`, `members/{id}/renew/` | owner, receptionist |
| `payments/` (list, create, `/{id}/void/`) | read and create: owner, receptionist. void: owner |
| `attendance/` (list, create, delete) | read and create: owner, receptionist. delete: owner |
| `imports/` (+ `confirm/`, `template/`) | owner only |
| `staff/invitations/` (+ `{id}/` revoke), `staff/members/` (+ `{id}/` patch role, delete = deactivate) | owner only |
| `staff/accept-invitation/` | public (token) |
| `staff/create/` | owner only. Creates a receptionist or trainer login directly |
| `staff/members/{id}/reset-password/` | owner only |
| `trainer-assignments/` (list, create, `/{id}/unassign/`, `trainers/`) | read: owner, receptionist, trainer (own). write: owner, receptionist |
| `workout-plans/` (list, create, retrieve, patch) | read: all roles. write: owner, trainer |
| `member-workout-plans/` (list, create, retrieve, `/{id}/end/`) | read: all roles (trainer: own members). write: owner, trainer (own members) |
| `notifications/` (list with `unread`, `/{id}/read/`, `read-all/`) | owner only; clients cannot create |
| `reports/revenue/` (`date_from`, `date_to`, `group=day/week/month`) | owner |
| `reports/attendance/` (dates, `absent_days`) | owner, receptionist |
| `reports/renewals/` (`within_days`, `recent_days`) | owner, receptionist |
| `reports/members/` (headcounts) | owner, receptionist |
| `reports/member-list/` (`group=active/expired/new/expiring/checkins`, `min_days`, `max_days`) | owner, receptionist |
| `reports/plans/{id}/` (plan details, current and previous members) | owner, receptionist |
| `reports/dues/` (total due, count, `collected_today`, rows per member) | owner, receptionist |
| `reports/recent-payments/` (latest 30 with member names) | owner, receptionist |
| `reports/alerts/` (live bell items: expired, expiring, payment, new_member) | owner, receptionist |
| `reports/search/?q=` (members by name/phone, plans by name) | owner, receptionist |

---

## 9. Roles in practice

- **Owner:** everything, including staff, import, voiding payments, cancelling subscriptions, revenue, and the bell.
- **Receptionist:** front desk: check-in, members, payments and dues, subscriptions, plans (add and edit, owner is notified), assigning trainers, dashboard without revenue, bell, search, WhatsApp reminders. Can view workout plans, not change them. Cannot void payments, cancel subscriptions, import, manage staff.
- **Trainer:** sees only assigned members, builds workout plans and assigns them to his own members. Cannot check in, see payments, add members or change plans. His home page lists "My members". No bell, no search.

---

## 10. Frontend map (`frontend/src`)

- `main.jsx` imports the Inter font and `index.css`, wraps the app in `BrowserRouter` and `AuthProvider`.
- **`AuthContext.jsx` (important, the old doc was imprecise):** `useAuth()` returns `{ session, loading, login, logout }`. `session` is `{ user, gym, role }` or `null`. Pages do `const { session } = useAuth(); const { user, gym, role } = session;`. `user` has at least `full_name` (and probably `email`). `login(email, password, role)`.
- **`api.js`:** `api(path, { method = "GET", body })`. The path **excludes** the `/api` prefix (use `api("/reports/dues/")`). Errors are thrown with `.status` and `.data`; `errorText(err)` turns any error into one readable sentence. Always use these two.
- `format.js` (`formatMoney` hard-coded INR, `formatDate` DD-MM-YYYY). `whatsapp.js` (`whatsappLink(phone, message)` builds `wa.me` links, 10-digit numbers get +91).
- **`App.jsx`:** guards `RequireAuth`, `FrontDesk` (owner + receptionist), `MemberRead` (adds trainer), `OwnerOnly`. **All logged-in routes must sit inside the single `<Route element={<RequireAuth><Layout /></RequireAuth>}> ... </Route>` group.** A route placed after its closing tag renders without sidebar, padding or text colour (this bug happened with `/payments`). Routes include `/lists/:group`, `/plans/:id`, `/payments`, `/workouts`, `/members/:id`.
- **`components/Layout.jsx`:** sidebar (`NAV` array of `{ to, label, icon, roles }`; every icon used must be in the `lucide-react` import list or the whole app goes blank), gym brand, profile card with Log out, bottom nav on mobile, trainers see "My members". It renders **`<TopBar />`** above `<main>` (this replaced the old mobile-only header). Optional tidy-up still open: the Payments line sits first in `NAV`; move it under Plans.
- **`components/TopBar.jsx` (new):** sticky bar with `AlertsBell` (owner, receptionist), `ProfileMenu` (everyone) and a `useOutside` hook (click outside / Esc closes popups). The bell polls `/reports/alerts/` every 60 s, shows a red unread count, and each item links to `/members/:id`. "Read" state is stored in `localStorage` under `gym-seen-alerts-<user.id or email>` (capped at 300 ids), so it is per browser. On mobile the left side shows the gym name; on desktop the left side is **empty and reserved for the search box**.
- Shared inputs: `Field`, `SelectField`, `PaymentFields`, `WorkoutPanel`.
- Pages: `Login` (with Role dropdown), `Register`, `AcceptInvitation`, `Dashboard`, `CheckIn`, `Members`, `NewMember`, `MemberDetail`, `MemberList` (card drill-down), `Plans` (add/edit), `PlanDetail`, `Payments`, `Workouts`, `Import`, `Staff` (create login with reset password, plus invitations).
- **Dashboard** (owner and receptionist share `DeskOverview`): six clickable cards (check-ins today, active plans, expired plans, new members, expiring soon 3-5 days, pending dues; grid is 2 / 3 / 6 columns; the `Stat` value is `text-2xl xl:text-[1.4rem] truncate` so long amounts fit), bar charts with dashed gridlines and hover tooltips (revenue chart owner only), revenue this month by method (owner), Quick actions, and three lists with one-click WhatsApp icons (pending dues, recently expired, not visited recently). Trainer sees "My members".
- **`Payments.jsx`:** three summary cards (pending dues, members with dues, collected today), dues table with Collect and WhatsApp buttons, latest 30 payments. `MemberDetail` opens the pay form pre-filled from `?pay=1&sub=ID&amount=N`.
- WhatsApp: a link that opens WhatsApp with a typed message; a person presses Send. No automatic sending, and nothing records whether a reminder was sent.

---

## 11. What is left to do (suggested order, one small step at a time)

### A. Finish the top bar (in progress)

1. ~~Alerts endpoint + tests~~ done.
2. ~~Top bar, bell, profile menu~~ done and working.
3. ~~Search endpoint + tests~~ code written; **owner to confirm it is applied, green (67 tests) and committed**.
4. **Search box (next step).** New `frontend/src/components/SearchBox.jsx`, placed in `TopBar.jsx` on the left (desktop) and as a search icon that expands on mobile. Behaviour agreed with the owner (they saw a preview and liked it):
   - Input with placeholder "Search members, plans, pages" and a "Ctrl K" hint; `Ctrl/Cmd + K` focuses it, `Esc` closes the dropdown.
   - Debounce about 250 ms, then `api("/reports/search/?q=" + encodeURIComponent(q))`, only when `q` has 2+ characters.
   - Dropdown grouped **Members** (name, phone, inactive badge), **Plans** (name, days, price), **Pages** (static shortcuts: Payments, Check-in, Add member, Members, Plans, Workouts, plus Import and Staff for owner). Pages are filtered on the client by the typed text. Clicking opens `/members/:id`, `/plans/:id` or the page.
   - Hidden for trainers. Show "No matches" when empty. Use `textContent`/React text only (no HTML injection). Arrow-key navigation is a nice extra.
   - Colours: panel `bg-slate-900` with `border-slate-700`, emerald accents, same look as the bell dropdown.

### B. Features the owner asked for (after A, in this order, one commit each)

5. **Live check-in feed** on the dashboard (replace the "0" feeling with a list of who just checked in today: name, time, plan status, **red alert if the plan is expired**). Needs a small report endpoint (for example `reports/checkin-feed/`). Look at `attendance/models.py` first (does it record an override flag?). Member photos do not exist in the data; leave them for later.
6. **WhatsApp reminders upgrade:** editable message templates plus a **"reminder sent" log** (new tenant model such as `ReminderLog`: member, kind, sent_by, sent_at) so staff do not message the same person twice. Real automatic sending needs the paid WhatsApp Business API; not now.
7. **Enquiries / trial pipeline (leads):** new app `leads` with a `Lead` model (TenantOwnedModel: name, phone, source, status new/trial/converted/lost, trial date, notes, optional converted member), `TenantModelViewSet` for owner and receptionist, tests incl. Gym A vs Gym B, a Leads page, "Add enquiry" Quick action, and a "Convert to member" button that reuses `members/register/`.
8. **Settings page (owner only):** gym timings, GST number and invoice details, reminder templates; also expose timezone, currency and date format in the session payload and `format.js` (currently INR and DD-MM-YYYY are hard-coded).

### C. Earlier backlog

9. **Toast notifications** after saves, a **mobile drawer** menu, and the same new look on **Members, Staff, NewMember, CheckIn, Import** pages (consistent buttons and empty states).
10. **Merge or clarify the two notification systems:** the new bell shows live alerts for owner and receptionist; the backend `notifications` app (owner inbox, for example "receptionist edited a plan") exists with an API, but **the frontend does not currently show it** (the earlier `NotificationBell.jsx` is not in the owner's `Layout.jsx`; confirm whether the file exists). Suggested: show those owner notifications inside the same bell for the owner.
11. **Production setup:** `DEBUG=False`, `ALLOWED_HOSTS`, secure cookies, `CSRF_TRUSTED_ORIGINS`, real email backend (or a "Copy invite link" button on Staff), database settings. Needs `config/settings.py` with secrets removed.
12. **Trainer schedules** (not built; assignments already exist).
13. Pagination for plans, staff and invitations.
14. Optional: automatic WhatsApp/SMS via a business API, membership growth and plan distribution charts, real growth percentages, more owner notifications (for example staff deactivating members), staff attendance.

### Ideas considered and deliberately not done

- **Role switcher at the top right:** unsafe, role comes from the login. The profile menu shows the role as text instead.
- **Member photos on check-in:** no photo field exists yet.

---

## 12. Known gaps and things to verify

- `format.js` hard-codes INR; the WhatsApp helper assumes +91 for 10-digit numbers.
- Plan, staff and invitation lists are not paginated. Members, payments, attendance and imports are (25 per page). Notifications show the latest 50 and are never cleaned up.
- Invitation and direct-staff views are plain `APIView`s that filter by `request.gym` manually; `Invitation` is not a `TenantOwnedModel`. They are tested.
- Email is console-only; invitations are not delivered. No CI, no Docker, no deployment setup.
- Report endpoints compute some groups in Python (absent members, renewals, dues, alerts). Fine for one gym's size; revisit at tens of thousands of members.
- Dues only count payments linked to a subscription (see section 7).
- Bell "read" state lives in the browser's `localStorage` (per browser, not per account on the server).
- Alerts only look at each member's newest plan; a member with a future-dated renewal does not appear as expired.
- Staff created directly have no phone number. The owner's account cannot be reset from the app.
- The dues work, alerts and top bar were committed in separate commits per the owner; the search commit and the Payments sidebar order tidy-up may still be pending. Always run `git status` and commit from the right folder.
- Resolved earlier: plan DELETE crash (now 405), date-of-birth check uses `gym_today`, two `staff/tests.py` tests outside the class now run, old tests updated for the new trainer and receptionist rules.

---

## 13. Conventions for the LLM continuing the work

1. Read this document and the repo `README.md` before changing anything.
2. Follow the five rules in section 6 for every new model, serializer and endpoint.
3. Tests alongside the code: happy path, role permissions, Gym A versus Gym B isolation. Follow `attendance/tests.py` and the `DuesTests`, `AlertsTests`, `SearchTests` classes at the end of `reports/tests.py` (they use the helpers `make_gym`, `make_user`).
4. Keep business logic in serializers or service functions; keep views thin.
5. Use database constraints for important rules; return clean 4xx errors for races, not 500s.
6. Commit one feature at a time with clear messages (and tell the owner which folder to run Git in).
7. Update `README.md` and this handoff when a step is finished (add the new API rows to section 8).
8. Frontend: reuse `api()`, `errorText()`, shared fields, role guards, and the card class `bg-slate-800/50`. Use lucide icons and the Inter font. Do not show invented numbers. Remember to add new lucide icons to the import list.
9. Ask for the files you need; do not guess code you have not seen. Typical files to request: the page or component being changed, `Layout.jsx`, `App.jsx`, `api.js`, and for backend work the top of `reports/views.py` plus the relevant `models.py`.
10. After every frontend step tell the owner exactly what they should see, and what to paste back (F12 Console red text, terminal red text, or a screenshot) if it does not work.

---

## 14. Prompt to start the next chat

> I am a complete beginner. I have attached my project handoff document (CONTEXT.md) and my gym-saas code. All five milestones are done and the polish round is nearly finished: pending dues, Payments page, top bar with bell and profile menu, alerts and search endpoints. Please start by helping me run `git status` and the reports tests (expect 67 tests OK), then build step 4 in section 11: the search box in the top bar. After that continue with section 11 in order, one small step at a time, with exact commands for Windows, only the edits (not full files, except new files), and ask me for the files you need.
