# TESTING

Current state (verified): **no test runner, no test files.** This doc defines the minimum needed to make the single-organization conversion safe, without over-building.

## 1. Layers

| Layer | Tool | Scope |
|---|---|---|
| Static | `npx tsc --noEmit`, `npm run lint` | Every change |
| Unit | Vitest (dev dependency — pending decision D9) | `src/lib/auth/jwt.ts`, `src/lib/auth/authorize.ts`, `src/app/api/rbac/_lib.ts` pure logic; DB calls mocked or run against a test DB |
| API smoke | `scripts/smoke.mjs` (Node 20 `fetch`, no dependency) against a running dev server + seeded test DB | Cases below |
| Manual | Checklist below | UI flows |

Test DB: separate database (`DATABASE_URL` in `.env.test`), rebuilt with `db:migrate` + `db:seed` + `db/seeds/0002_dev_users.sql` (users: superadmin, admin, guard). Never run tests against production.

## 2. Smoke cases (IDs referenced in TASKS.md)

**Security (P1)**
- S-01 Logged out: GET each dashboard URL from `sidebar/data.tsx` → 307 to `/login?callbackUrl=…`
- S-02 Logged out: public pages (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`) → 200, no loop
- S-03 `POST /api/led` logged out → 401; as guard without permission → 403; as authorized → 200 + `audit.audit_logs` row
- S-04 Login unknown email vs wrong password → identical status and body
- S-05 Login inactive user with wrong password → same generic error (status not revealed)
- S-06 N failed logins → account locked; correct password during lock → still rejected

**Auth (P4)**
- A-01 SUPER_ADMIN whose role/assignment has no organization logs in (was broken)
- A-02 ADMIN and GUARD log in; JWT payload has no `organizationId`
- A-03 `GET /api/auth/me` → no `organization_id`; `company.name` present (if implemented)
- A-04 Register → verify email → login
- A-05 `requirePermission`: direct permission allowed, inherited permission allowed, inactive permission/module denied, revoked session denied
- A-06 Pre-cut-over cookie → treated as logged out

**RBAC (P5)** — run as SUPER_ADMIN, ADMIN, GUARD
- R-01 list roles (no `organizationId` filter needed; ADMIN sees rule-defined subset)
- R-02 create custom role; duplicate code → 409
- R-03 update / deactivate role; system role edit by ADMIN → 403
- R-04 role users list; R-05 permission matrix
- R-06 delegation CRUD; duplicate → 409
- R-07 permission grant CRUD; R-08 grant validate
- R-09 inheritance CRUD + cycle validation
- R-10 permission roles + impact
- R-11 GUARD → 403 on every `/api/rbac/*`
- R-12 audit rows written for every mutation, without organization

**Company (P6)**
- C-01 GET `/api/company`; C-02 PATCH as SUPER_ADMIN ok, as GUARD 403
- C-03 settings GET/PUT round-trip; C-04 statistics counts match `core.users`
- C-05 `GET /api/admin/users` has no organization fields
- C-06 `/api/organizations` → 404

## 3. Regression baseline
Before any change (P0-08) save responses of: login (each role), `/api/auth/me`, `GET /api/rbac/roles`, `/api/rbac/permissions`, `/api/rbac/modules`, org settings GET. After P3 they must be identical; after P4–P6 they may differ **only** by removed organization fields.

## 4. Manual checklist (P7)
- M-01 `/system-settings` shows company profile from DB
- M-02 Edit + save company profile and a setting; reload persists; audit row exists
- M-03 Sidebar has no Organization Management; `/organization-management` → 404
- M-04 Login → logout → login: no Redux errors in console
- M-05 RBAC role form has no scope/organization field
- M-06 Delegation and permission-grant dialogs have no organization field
- M-07 Header shows company name (if implemented)
- M-08 Full click-through of every sidebar link as SUPER_ADMIN, ADMIN, GUARD: no crash, correct access

## 5. Definition of done for a task touching auth/RBAC/DB
tsc + lint clean · related smoke cases pass · unit tests added/updated for changed helpers · TASKS.md evidence recorded · CHANGELOG line added.
