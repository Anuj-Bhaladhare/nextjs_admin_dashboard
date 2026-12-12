# TESTING

Current state (2026-12-11): Vitest unit tests (`npm test`, `tests/unit/**`) and the smoke runner (`npm run smoke`, `scripts/smoke.mjs`) exist; S-01…S-06 implemented, A/R/C cases listed as "not implemented yet". This doc defines the minimum needed to make the single-organization conversion safe, without over-building.

## 1. Layers

| Layer | Tool | Scope |
|---|---|---|
| Static | `npx tsc --noEmit`, `npm run lint` | Every change |
| Unit | Vitest (dev dependency, D9) — `npm test`; config `vitest.config.ts` (`@/` alias, `server-only` → `tests/mocks/server-only.ts`); tests in `tests/unit/**/*.test.ts` | `src/lib/auth/jwt.ts`, `src/lib/auth/authorize.ts`, `src/app/api/rbac/_lib.ts` pure logic; DB calls mocked or run against a test DB |
| API auth audit | `scripts/audit-api-auth.mjs` (`npm run audit:api-auth`, P10-02): static check that every exported handler in `src/app/api/**/route.ts` calls `requireUser/requirePermission/requireActor/requireRole` first, except the listed public routes; exit 1 on any handler without auth | All API routes |
| API smoke | `scripts/smoke.mjs` (Node 20 `fetch`, no dependency) against a running dev server + seeded test DB — `npm run smoke [-- --only S,A,R,C] [-- --list]`; PASS/FAIL/SKIP per case ID, exit 1 on any FAIL | Cases below |
| Manual | Checklist below | UI flows |

Test DB: separate database (`DATABASE_URL` in `.env.test`). Never run tests against production.

### 1.1 Build the test database

```bash
cp .env.test.example .env.test        # then set DATABASE_URL (…/secure_gate_control_test) and the TEST_* passwords
createdb secure_gate_control_test     # or: psql -d postgres -c "CREATE DATABASE secure_gate_control_test"
set -a; . ./.env.test; set +a         # the db scripts read DATABASE_URL / TEST_* from the environment first
npm run db:migrate                    # 0000 baseline + 0001–0003 (0001 is a no-op on an empty DB)
npm run db:seed                       # company profile, modules, 86 permission codes, roles
npm run db:seed:dev-users:generate    # writes db/seeds/0002_dev_users.sql from TEST_* (bcrypt hashes; gitignored)
npm run db:seed:dev                   # creates the users: superadmin, admin, supervisor, guard, data-entry,
                                      #   inactive (SUSPENDED), lockout (S-06 locks it for 15 min)
```
Rebuild from scratch: drop and re-create the database, then repeat. Rebuilding is the way to unlock the lockout account early.

### 1.2 Run

```bash
npm test                                             # unit tests; *.db.test.ts run only when AUTHZ_TEST_DATABASE_URL is set (test DB, fixtures cleaned up)
DATABASE_URL=<test DB url> npm run dev               # app against the test DB (env beats .env/.env.local)
npm run smoke -- --only S                            # smoke reads .env.test for BASE_URL and TEST_*
```
Next.js allows one `next dev` per project folder: stop the normal dev server first. Cases whose accounts are not configured are SKIPPED with the reason (never PASS). `SMOKE_ALLOW_DEVICE_COMMANDS=1` lets S-03 send a real MQTT command — off by default.

## 2. Smoke cases (IDs referenced in TASKS.md)

**Security (P1)**
- S-01 Logged out: GET each app URL from `sidebar/data.tsx` (`operationsItems`, `administrationItems`, `accountItems` — 26 paths; not the template demo links in `navItems`/`othersItems`) → 307 to `/login?callbackUrl=…`
- S-02 Logged out: public pages (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`) → 200, no loop
- S-03 `POST /api/led` logged out → 401; as a role without `gate.control` (DATA_ENTRY_OPERATOR) → 403; as authorized → 200 + `audit.audit_logs` row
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
- R-01 list roles (no `organizationId` filter; SUPER_ADMIN and ADMIN both see every role, system roles included — D16, ARCHITECTURE.md §9)
- R-02 create custom role; duplicate code → 409
- R-03 update / deactivate role; system role edit by ADMIN → 403
- R-04 role users list; R-05 permission matrix
- R-06 delegation CRUD; duplicate → 409
- R-07 permission grant CRUD; R-08 grant validate
- R-09 inheritance CRUD + cycle validation
- R-10 permission roles + impact
- R-11 every `/api/rbac/*` handler: logged out → 401; GUARD, SUPERVISOR, DATA_ENTRY → 403
- R-12 audit rows written for every mutation, without organization (reads `audit.audit_logs` via `DATABASE_URL`; `SMOKE_ALLOW_CATALOG_WRITES=1` adds module/permission creation)
- R-13 (D10) assigning a second active role to a user is rejected (API 409; DB index `uq_user_roles_one_active` blocks direct inserts)

**Company (P6)**
- C-01 GET `/api/company` → 200 for every role, 401 logged out; C-02 PATCH as SUPER_ADMIN ok (restored, audited), as ADMIN and GUARD 403, invalid bodies 400
- C-03 settings GET/PUT round-trip (key `smoke.c03` is left in place), ADMIN read-only, GUARD 403; C-04 statistics counts match `core.users` (via `DATABASE_URL`), GUARD 403
- C-05 `GET /api/admin/users` has no organization fields or duplicate rows, matches `core.users`; GUARD 403 on GET (`users.read`) and POST (`users.create`)
- C-06 `/api/organizations/**` and `/api/users/me/organizations` → 404 (logged out and logged in); `/api/docs` has no organization path or tag

## 3. Regression baseline
Before any change (P0-08) save responses of: login (each role), `/api/auth/me`, `GET /api/rbac/roles`, `/api/rbac/permissions`, `/api/rbac/modules`, org settings GET. After P3 they must be identical; after P4–P6 they may differ **only** by removed organization fields.

## 4. Manual checklist (P7)
- M-01 `/system-settings` shows company profile from DB; SUPER_ADMIN can edit, ADMIN sees it read-only (badge, disabled fields, no Save)
- M-02 Edit + save company profile and a setting; success toast; reload persists; invalid value shows the API error; audit rows `COMPANY_PROFILE_UPDATED` / `APP_SETTING_UPDATED` exist
- M-03 Sidebar has no Organization Management; `/organization-management` → 404
- M-04 Login → logout → login: no Redux errors in console
- M-05 RBAC role form has no scope/organization field
- M-06 Delegation and permission-grant dialogs have no organization field
- M-07 Sidebar header shows the company name (and logo when `logo_url` is set); without a company row it shows `NEXT_PUBLIC_APP_NAME` / "SecureGateControl"
- M-08 Full click-through of every sidebar link as SUPER_ADMIN, ADMIN, GUARD: no crash, correct access

## 5. Definition of done for a task touching auth/RBAC/DB
tsc + lint clean · related smoke cases pass · unit tests added/updated for changed helpers · TASKS.md evidence recorded · CHANGELOG line added.
