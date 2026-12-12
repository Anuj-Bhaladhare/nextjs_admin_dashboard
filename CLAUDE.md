# CLAUDE.md — SecureGate (single company)

Guidance for Claude Code working in this repository. Keep it short; details live in `docs/`.

## 1. What this project is

SecureGate (`smart_gate_monitoring` in `package.json`) is an admin dashboard for physical access control:
gates, devices (ESP32 over MQTT), employees, visitors, credentials, access logs, plus user / role / permission management.

**It is a single-company application.** The one company is the one that runs the system (seed data: "Indian Force
Security Services", code `IFSS-GROUP-00001`). The conversion from the earlier multi-organization design is finished
on the schema side (contract migration `0005`, applied on dev 2026-12-12; staging/production follow the runbook in
`CHANGELOG.md`). Read `docs/ARCHITECTURE.md` (design and decision log) before touching anything company-, auth- or
RBAC-related; open work is in `docs/TASKS.md`; setup in `README.md`.

## 2. Single-company rules (non-negotiable)

1. There is exactly **one** company. Never add `organization_id`/tenant columns, `organizationId`/company-id params, company switchers, or per-company filters. The organization tables and columns no longer exist (migration `0005`).
2. Company identity (name, logo, address, timezone…) lives in the single-row table `core.company_profile`; app configuration in `core.app_settings`. Read them; never "select a company". API: `/api/company`, `/api/company/settings`.
3. Grouping *inside* the company (buildings, gates, departments) is real business structure — keep it. Restrict a user to parts of the company with `rbac.user_data_scopes` (scope_type + scope_id), never with a company id.
4. Roles are global. Role `code` is unique across the table. Authorization checks use **permission codes** (`requirePermission`, codes in `docs/ARCHITECTURE.md` §8) or the role **code** — never role `name` (names are display text).
5. Two administrative roles remain: `SUPER_ADMIN` (system owner) and `ADMIN` (day-to-day manager, limited by `rbac.role_permission_grants` / `rbac.role_delegations`). Operational roles (GUARD, SUPERVISOR, …) are data, not code. *(Decision D3, accepted.)*
6. A user has **at most one active role** (D10). Never write code that picks "the first" of several active roles or unions permissions across user roles.
7. Schema changes that remove or rename something follow **expand → switch code → contract**: never drop a column/table until no code reads it, and ship the contract step separately with a tested backup (see `docs/DATABASE.md`, as done for `0001`–`0005`).

## 3. Tech stack (existing — do not swap)

Next.js 16 App Router · React 19 · TypeScript (strict) · Tailwind 4 · Redux Toolkit (`redux-persist` is installed but not used) · PostgreSQL via raw `pg` (`src/lib/db/client.ts`, no ORM) · JWT with `jose` + DB-backed sessions (`auth.sessions`) · bcryptjs · nodemailer/react-email · MQTT (`mqtt`) · next-intl · Swagger via JSDoc (`src/lib/swagger`, page `/api-docs`) · MUI DataGrid.
Do not add an ORM, auth library, or state library. New dependencies need a stated reason in the PR and in `CHANGELOG.md`.

## 4. Folder map

```
src/app/(auth)/…                 login, register, forgot/reset password, verify email
src/app/(dashboard)/(operations)/ dashboard, gate-control, live-monitoring, … (mostly placeholders)
src/app/(dashboard)/(admin)/      system-settings (company profile + app settings), user-management, role-permission-management, …
src/app/(dashboard)/(account)/    my-profile, change-password, my-sessions, logout
src/app/api/auth/*               auth API (real)
src/app/api/rbac/*               RBAC API (real; shared helpers in rbac/_lib.ts)
src/app/api/company/*            company profile, app settings, statistics
src/app/api/admin/users/*        user management API (list real; rest is backlog: docs/API-Architecture/user_management.md)
src/lib/auth/                    jwt.ts, session.ts, cookie.ts, authorize.ts (requireUser/requirePermission), permissions.ts
src/lib/db/                      client.ts (pool)
src/lib/mqtt/                    MQTT client/service
src/proxy.ts                     Next.js 16 proxy (route guard)
src/constants/apiEndpoints.ts    frontend endpoint registry
src/redux/                       store + slices (user, company)
src/layout/app-layout/sidebar/data.tsx  navigation
docs/                            architecture, database, plan, tasks, testing, API backlog, module specs, archive/ (history only)
db/migrations/, db/seeds/, db/checks/  schema (only source of truth), reference data, read-only checks
scripts/                         migrate, seed, create-super-admin, smoke, capture-baseline
```
Route groups like `(admin)` do **not** appear in URLs: `/gate-control`, not `/operations/gate-control`.

## 5. Coding conventions

- API handlers: `export const GET/POST/... = async (request) => { try { … } catch { … } }`, respond with `jsonResponse({ status, message, data }, code)` from `src/app/api/jsonResponse.ts`.
- Every API route must start with an auth check: `requirePermission("<code>")` from `src/lib/auth/authorize.ts` (or `requireUser()` when any logged-in user may call it). No unauthenticated route except: login, register, forgot/reset password, verify email, refresh, health, docs.
- SQL: parameterized queries only (`$1…`). Never interpolate user input. Multi-statement writes use a transaction (`BEGIN/COMMIT/ROLLBACK` with `pool.connect()`), as in `rbac/roles/route.ts`.
- Repositories return data or `null`/throw — **never return a `NextResponse` from a repository**.
- Validate UUIDs with `isUuid()` from `rbac/_lib.ts`; validate bodies with `readJson()`.
- Write an audit row (`audit()` in `rbac/_lib.ts`) for every create/update/delete of users, roles, permissions, settings.
- Keep Swagger JSDoc on each handler accurate when you change it.
- Frontend calls go through `API_ENDPOINTS` + `relayService` (`src/axios/hook`). Add endpoints there, not inline.
- One readable statement per line. If you must reformat a file, do it in its own commit with no logic change.

## 6. Database conventions

- Schemas: `core`, `rbac`, `auth`, `audit`. UUID PKs (`gen_random_uuid()`), `created_at/updated_at TIMESTAMPTZ`, snake_case.
- Schema changes go in numbered SQL migrations under `db/migrations/NNNN_description.sql` (`npm run db:migrate`; each file runs in one transaction; destructive files have no `-- down` section) — never edit a live DB by hand, never edit an applied migration.
- `db/migrations/` is the only definition of the schema; reference data lives in idempotent `db/seeds/*.sql`. Old schema files in `docs/archive/` are history — never run or copy them.
- No destructive operation (DROP, TRUNCATE, DELETE without WHERE) without a fresh backup and an explicit task in TASKS.md.

## 7. Auth & authorization rules

- Session = JWT in httpOnly cookie (`ACCESS_TOKEN_COOKIE`) **and** a row in `auth.sessions` matched by token hash. `getCurrentUser()` in `src/lib/auth/session.ts` is the single source of the current user.
- JWT payload: `sub`, `jti` (session id), `roleId`, `userRole` (role code). No company/tenant claim.
- Page protection: `src/proxy.ts` treats **every** page as private except an explicit public list (login, register, forgot/reset password, verify email; `/api-docs` outside production). Keep new public pages on that list deliberately.
- Hardware commands (MQTT publish) require an authenticated user with the gate-control permission and must be audited.
- Login errors must not reveal whether an email exists or the account status before the password is checked.

## 8. Security requirements

- Secrets only in `.env.local` (never committed). `src/lib/mqtt/password.txt` was deleted in P0-02, but old credentials remain in git history — never restore it. Do not put passwords in `.vscode/` or any tracked file. Keep `.env.example` up to date when adding `process.env.*`.
- Cookies: httpOnly, `secure` in production, `sameSite=lax`.
- Never log tokens, password hashes, or full request bodies of auth routes.

## 9. Testing

Unit tests: `npm test` (Vitest, `tests/unit/**`). API smoke: `npm run smoke -- --only S` against a dev server on the test DB (`docs/TESTING.md` §1.1–1.2). Minimum for any PR that touches auth/RBAC/DB: `npx tsc --noEmit`, `npm run lint`, `npm test`, the smoke cases for the area, and the manual checklist items for the affected area.

## 10. Do not change without a task

- `src/lib/db/client.ts` (pool singleton), `src/lib/auth/cookie.ts`, password hashing (bcrypt), session hashing (`hashAccessToken`).
- Working UI: `my-profile`, `/api/users/me/profile`, auth pages, sidebar component structure, i18n setup, email layout.
- RBAC business rules in `rbac/_lib.ts` (`validatePermissionAssignment`, system-role protection, role visibility D16).
- Migrations `0000`–`0005` once applied anywhere.
- `AGENTS.md` holds blocks generated by `next dev` plus a pointer to this file; this file wins on project rules.

## 11. Workflow

1. Read the task in `docs/TASKS.md` (and its `docs/PLAN.md` section, if any) before starting.
2. Do one task (or a tight group) per change; keep the app building after each.
3. After finishing: tick the task in `TASKS.md` only once verified, add a line to `CHANGELOG.md`.
4. If you make or change an architectural decision, update `docs/ARCHITECTURE.md` (decision log) in the same change.
5. If reality differs from the docs (a file moved, a query differs), fix the docs — don't silently diverge.
