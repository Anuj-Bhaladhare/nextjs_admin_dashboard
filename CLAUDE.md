# CLAUDE.md — SecureGate (single-organization)

Guidance for Claude Code working in this repository. Keep it short; details live in `docs/`.

## 1. What this project is

SecureGate (`smart_gate_monitoring` in `package.json`) is an admin dashboard for physical access control:
gates, devices (ESP32 over MQTT), employees, visitors, credentials, access logs, plus user / role / permission management.

**The project is being converted from a partial multi-organization design to a single-organization application.**
The one organization is the company that runs the system (seed data: "Indian Force Security Services", IFSS).
Read `docs/ARCHITECTURE.md` (why) and `docs/PLAN.md` (how) before touching anything organization-, auth- or RBAC-related.
Track progress in `docs/TASKS.md`.

## 2. Single-organization rules (non-negotiable)

1. There is exactly **one** organization. Never add `organization_id` columns, `organizationId` params, org switchers, or per-org filters.
2. Company identity (name, logo, address, timezone…) lives in the single-row table `core.company_profile`; app configuration in `core.app_settings`. Read them; never "select an organization".
3. Grouping *inside* the company (buildings, gates, departments) is real business structure — keep it. Restrict a user to parts of the company with `rbac.user_data_scopes` (scope_type + scope_id), not with organizations.
4. Roles are global. Role `code` is unique across the table. Authorization checks use **role code / permission code**, never role `name` (names are display text; today code mixes `"SUPER_ADMIN"` and `"SUPER ADMIN"`).
5. Two administrative roles remain: `SUPER_ADMIN` (system owner) and `ADMIN` (day-to-day manager, limited by `rbac.role_permission_grants` / `rbac.role_delegations`). Operational roles (GUARD, SUPERVISOR, …) are data, not code. *(Decision D3, accepted.)*
6. A user has **at most one active role** (D10). Never write code that picks "the first" of several active roles or unions permissions across user roles.
7. While the migration is in progress, follow **expand → switch code → contract**: never drop a column/table until no code reads it (see `docs/DATABASE.md`).

## 3. Tech stack (existing — do not swap)

Next.js 16 App Router · React 19 · TypeScript (strict) · Tailwind 4 · Redux Toolkit + redux-persist · PostgreSQL via raw `pg` (`src/lib/db/client.ts`, no ORM) · JWT with `jose` + DB-backed sessions (`auth.sessions`) · bcryptjs · nodemailer/react-email · MQTT (`mqtt`) · next-intl · Swagger via JSDoc (`src/lib/swagger`, page `/api-docs`) · MUI DataGrid.
Do not add an ORM, auth library, or state library. New dependencies need a stated reason in the PR and in `CHANGELOG.md`.

## 4. Folder map

```
src/app/(auth)/…                 login, register, forgot/reset password, verify email
src/app/(dashboard)/(operations)/ dashboard, gate-control, live-monitoring, … (mostly placeholders)
src/app/(dashboard)/(admin)/      user-, role-permission-, organization-management (→ becomes company settings), …
src/app/(dashboard)/(account)/    my-profile, change-password, my-sessions, logout
src/app/api/auth/*               auth API (real)
src/app/api/rbac/*               RBAC API (real; shared helpers in rbac/_lib.ts)
src/app/api/admin/users/*        user management API (partly stub)
src/app/api/organizations/*      TO BE REMOVED/REPLACED (see PLAN)
src/lib/auth/                    jwt.ts, session.ts, cookie.ts, permissions.ts
src/lib/db/                      client.ts, tables/RBAC_TABLES.sql, query/*.sql (seed)
src/lib/mqtt/                    MQTT client/service
src/proxy.ts                     Next.js 16 proxy (route guard)
src/constants/apiEndpoints.ts    frontend endpoint registry
src/redux/                       store + slices (organization slice to be removed)
src/layout/app-layout/sidebar/data.tsx  navigation
docs/                            specs, plans, module specs (docs/Modules/0xx_*.md)
```
Route groups like `(admin)` do **not** appear in URLs: `/gate-control`, not `/operations/gate-control`.

## 5. Coding conventions

- API handlers: `export const GET/POST/... = async (request) => { try { … } catch { … } }`, respond with `jsonResponse({ status, message, data }, code)` from `src/app/api/jsonResponse.ts`.
- Every API route must start with an auth check (`requireActor()` today → `requirePermission()` after PLAN phase 3). No unauthenticated route except: login, register, forgot/reset password, verify email, refresh, health, docs.
- SQL: parameterized queries only (`$1…`). Never interpolate user input. Multi-statement writes use a transaction (`BEGIN/COMMIT/ROLLBACK` with `pool.connect()`), as in `rbac/roles/route.ts`.
- Repositories should return data or `null`/throw — **never return a `NextResponse` from a repository** (current `login.repository.ts` does; this causes bugs).
- Validate UUIDs with `isUuid()` from `rbac/_lib.ts`; validate bodies with `readJson()`.
- Write an audit row (`audit()` in `rbac/_lib.ts`) for every create/update/delete of users, roles, permissions, settings.
- Keep Swagger JSDoc on each handler accurate when you change it.
- Frontend calls go through `API_ENDPOINTS` + `relayService` (`src/axios/hook`). Add endpoints there, not inline.
- One readable statement per line in new code (several RBAC routes are minified one-liners — reformat only files you are already changing).
- Remove `route copy.ts` duplicates only in their PLAN task, not opportunistically.

## 6. Database conventions

- Schemas: `core`, `rbac`, `auth`, `audit`. UUID PKs (`gen_random_uuid()`), `created_at/updated_at TIMESTAMPTZ`, snake_case.
- Schema changes go in numbered SQL migrations under `db/migrations/NNNN_description.sql` (created in PLAN phase 2) — never edit a live DB by hand, never edit an applied migration.
- `src/lib/db/tables/RBAC_TABLES.sql` and `docs/tables.sql` are **drifted copies** (RBAC_TABLES has `core.user_profiles`). Until P0-04 confirms which matches the live DB, treat the live DB as truth.
- No destructive operation (DROP, TRUNCATE, DELETE without WHERE) without a fresh backup and an explicit task in TASKS.md.

## 7. Auth & authorization rules

- Session = JWT in httpOnly cookie (`ACCESS_TOKEN_COOKIE`) **and** a row in `auth.sessions` matched by token hash. `getCurrentUser()` in `src/lib/auth/session.ts` is the single source of the current user.
- JWT payload after migration: `sub`, `jti` (session id), `roleId`, `userRole` (role code). No organization claim.
- Page protection: `src/proxy.ts` must cover **every** dashboard URL (it currently lists only `/dashboard`, `/admin`, … — see TASKS P1-01).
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
- RBAC business rules in `rbac/_lib.ts` (`validatePermissionAssignment`, system-role protection) — remove the organization parts only.
- `AGENTS.md` is the older brief for the RBAC UI module (its absolute path is from the original developer's machine). Follow it for RBAC UI scope, but where it conflicts with single-organization rules, this file wins.

## 11. Workflow

1. Read the relevant section of `docs/PLAN.md` and the task in `docs/TASKS.md` before starting.
2. Do one task (or a tight group) per change; keep the app building after each.
3. After finishing: tick the task in `TASKS.md` only once verified, add a line to `CHANGELOG.md`.
4. If you make or change an architectural decision, update `docs/ARCHITECTURE.md` (decision log) in the same change.
5. If reality differs from the docs (a file moved, a query differs), fix the docs — don't silently diverge.
