# PLAN — Convert SecureGate to a single-organization application

Companion docs: `docs/ARCHITECTURE.md` (findings + decisions), `docs/DATABASE.md` (SQL), `docs/TASKS.md` (checklist, same IDs), `docs/TESTING.md`.
Strategy: **expand → switch code → contract**. The app must build and log in after every phase.

```
P0 Baseline & safety ─┬─► P2 DB design ─► P3 DB expand ─► P4 Auth ─► P5 RBAC API ─► P6 Company & Users API ─► P7 Frontend ─► P8 DB contract ─► P9 Cleanup & docs ─► P10 Validation & release
P1 Security blockers ─┘        (P1 runs in parallel with P2/P3; must finish before P10)
                                              P7 RBAC-UI tasks can start once P5 API shape is fixed
```

---

## P0 — Baseline & safety

**Objective:** a reproducible starting point that can be rolled back.

**Tasks**
1. Put the project under git (it has no `.git` in the delivered archive); commit current state as `baseline`. Add `.gitignore` entries: `.env*` (except `.env.example`), `*.tsbuildinfo`, `backups/`.
2. Rotate the credentials found in `src/lib/mqtt/password.txt`; move any needed values to `.env.local`; delete the file in a commit *after* rotation. If the repo was ever pushed, treat the old secrets as leaked.
3. Create `.env.example` with every variable read in code: `DATABASE_URL, JWT_SECRET, JWT_ISSUER, JWT_AUDIENCE, APP_NAME, APP_URL, NEXT_PUBLIC_APP_URL, SMTP_PORT, SMTP_SECURE, EMAIL_REPLY_TO, MQTT_BROKER_URL, MQTT_USERNAME, MQTT_PASSWORD, MQTT_TOPIC, SMTP_HOST, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM` (the last four are read through `requiredEnv()` in `src/lib/email/email.config.ts`).
4. Identify the live schema: `pg_dump --schema-only`, diff against `docs/tables.sql` and `src/lib/db/tables/RBAC_TABLES.sql`; record the result in `docs/DATABASE.md §1`.
5. Back up the database (`pg_dump -Fc`) and test a restore into a scratch DB.
6. `npm ci && npx tsc --noEmit && npm run lint && npm run build` — record the pre-existing error count so later phases don't get blamed for it.
7. Owner decisions (block P2) — **answered 2026-12-11** (`ARCHITECTURE.md §6`): D3 keep SUPER_ADMIN + ADMIN = yes; D10 one active role per user (multi-role = no); D11 company code `IFSS-GROUP-00001`; D12 timezone `Asia/Kolkata`; D8 revoke sessions at cut-over = yes; D9 Vitest = yes; D13 all non-IFSS orgs are deletable test data; D14 staging soak = 2 weeks.
8. Record current behaviour for regression: log in as each existing role, list roles/permissions via API, open org settings; save responses (`docs/TESTING.md §3`).
9. (D9) Add Vitest as a dev dependency: `npm i -D vitest`, `"test": "vitest run"` script, minimal `vitest.config.ts` (node environment, `@/` path alias), one trivial test to prove the runner works. Reason recorded in `CHANGELOG.md` (CLAUDE.md §3).

**Files:** `.gitignore`, `.env.example`, `src/lib/mqtt/password.txt`, `docs/DATABASE.md`, `package.json` + `vitest.config.ts` (task 9).
**Dependencies:** none. **Risks:** secrets already leaked; live schema differs from docs.
**Outcome / acceptance:** git baseline exists; no secrets in tree; backup restorable; live schema documented; decisions answered in `ARCHITECTURE.md §6`.
**Testing:** restore test; build baseline recorded.

---

## P1 — Security blockers (parallel with P2–P3)

**Objective:** close holes that would make any release unsafe, independent of org work.

**Tasks**
1. `src/proxy.ts`: replace the `privateRoutes` allow-list with "everything is private except public routes" (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/api-docs` (public only when `NODE_ENV !== "production"` — decided in P1-01), static assets). Done 2026-12-11; the matcher was also changed to `(?!api/|api$|…)` so `/api-docs` reaches the proxy. Logged-in users visiting `/login` → redirect to `/dashboard`.
2. `src/app/api/led/route.ts`: require an authenticated user with the gate-control permission (interim: `requireActor()`), write an audit row per command, validate body with `readJson()`.
3. `src/app/api/auth/login/route.ts` + `login.repository.ts`: repositories return `null` instead of `NextResponse`; check password **before** status; one generic 401 message for unknown email / wrong password; fix "confirm password" message; select the active, non-expired role deterministically (`WHERE is_active AND (expires_at IS NULL OR expires_at > NOW()) ORDER BY assigned_at`); keep the org lookup for now (removed in P4).
4. Add basic rate limiting / lockout using existing `core.users.failed_login_attempts` + `locked_until` columns (schema already supports it).

**Files:** `src/proxy.ts`, `src/app/api/led/route.ts`, `src/app/api/auth/login/*`.
**Dependencies:** P0-01. **Risks:** proxy change may redirect loops on public assets — test every public page.
**Acceptance:** unauthenticated GET of every dashboard URL → 307 to `/login`; unauthenticated `POST /api/led` → 401; unknown email and wrong password return identical responses; 5 failed logins lock the account for the configured period.
**Testing:** smoke script cases S-01…S-06 (`TESTING.md`).

---

## P2 — Database design & migration tooling

**Objective:** agreed target schema and a safe way to apply it.

**Tasks**
1. Create `db/migrations/`, `db/seeds/`, `scripts/migrate.mjs` (transactional, records `public.schema_migrations`), npm scripts `db:migrate`, `db:seed`. Commit `0000_baseline.sql` from P0-04 and mark it applied on the existing DB.
2. Run data pre-checks (`DATABASE.md §6`) on a copy of production and on dev.
3. Write down resolution for every pre-check hit (duplicate role codes, multi-org assignments, demo orgs) in TASKS P2-03. Pre-decided by the owner: every organization except `IFSS-GROUP-00001` is test data and is deleted (D13) — this cascades to its roles, user_roles, role_delegations, settings and memberships, so first list the users who would lose their only role (pre-check 7) and decide whether to re-assign them to an IFSS role. Users with more than one active role must be reduced to one (D10) before 0002, because 0002 adds a unique index that enforces it.
4. Write `0001_single_org_data_cleanup.sql` (approved P2-03 R1–R3; rows archived in `migration_archive`, reversible — D15), `0002_company_profile_expand.sql` (hardcodes company code `IFSS-GROUP-00001`, timezone default `Asia/Kolkata`) and `0003_rbac_single_org_expand.sql` (incl. one-active-role index, D10, and the delegation-trigger fix) with `-- down` sections (`DATABASE.md §3–4`). Done 2026-12-11.
5. Rewrite seed: `db/seeds/0001_reference_data.sql` (modules, permissions, `SUPER_ADMIN`, `ADMIN`, sample operational roles — **no organizations**), idempotent with `ON CONFLICT`. Include a documented way to create the first SUPER_ADMIN (script prompting for email/password, bcrypt hash) instead of the hardcoded SQL in `admin/users/route.ts` notes.

**Files:** new `db/**`, `scripts/migrate.mjs`, `package.json` (scripts only).
**Dependencies:** P0-04, P0-05, P0-07. **Risks:** role-code collisions; constraint names differ from defaults.
**Acceptance:** migrations apply cleanly on a restored copy and on an empty DB (baseline + 0001 + 0002 + 0003 + seeds); `down` sections tested.
**Testing:** apply → down → apply on scratch DB.

---

## P3 — Database expand (apply 0001, 0002, 0003)

**Objective:** new structures exist; old ones still work.

**Tasks**
1. Backup, then apply 0001, 0002 and 0003 to dev → staging → production.
2. Verify `core.company_profile` has exactly one row with the company data, and `core.app_settings` holds the former org settings.
3. Confirm the existing app (unchanged code) still logs in and RBAC pages still work.

**Dependencies:** P2. **Risks:** unique index creation fails on duplicates (caught by pre-checks).
**Acceptance:** both migrations recorded in `schema_migrations`; regression responses from P0-08 unchanged.

---

## P4 — Authentication & session

**Objective:** identity carries no organization.

**Tasks**
1. `src/lib/auth/jwt.ts`: remove `organizationId` from `AccessTokenPayload`, `createAccessToken`, and the verify type check. `userRole` = role **code**.
2. `src/lib/auth/session.ts`: remove `organization_id IS NOT DISTINCT FROM $5` and the 5th param; select `roles.code AS role_code, roles.name AS role_name`; return `{ id, role: role_code, roleName, sessionId, roleId }` (no `organization_id`).
3. `src/app/api/auth/login/route.ts` + `login.repository.ts`: delete `getOrganizationByOrganizationID` and its use; payload without `organizationId`.
4. `src/app/api/auth/me/route.ts` (+ `me.repository.ts`): drop `organization_id`; optionally add `company: { name, logoUrl }` from `core.company_profile`. Update Swagger block.
5. `src/app/api/auth/register/route.ts`, `refresh/route.ts`: no org references found in the audit — re-check after P4-1 type changes (`tsc` will flag), and confirm register assigns a role without `organization_id`.
6. Types: `src/types/auth.ts`, `src/layout/header/user-dropdown/type.ts`, `src/redux/slices/user/userTypes.ts`, `src/redux/slices/authSlices.ts` — remove org fields.
7. Create `src/lib/auth/authorize.ts`: `requireUser()`, `hasPermission(user, code)`, `requirePermission(code | code[])` (effective permissions = role_permissions of the user's single active role (D10) ∪ inherited via `role_inheritance`, active permissions/modules only; SUPER_ADMIN allowed). Make `requireActor()` and `requireRole()` delegate to it using role **codes**.
8. Cut-over: migration `0004_revoke_sessions_single_org.sql` runs `UPDATE auth.sessions SET revoked_at = NOW() WHERE revoked_at IS NULL;` (D8, accepted) with the deploy — users log in again. Announce the forced re-login to users before the deploy.

**Dependencies:** P3 (columns nullable), P1-03. **Risks:** missing a consumer of `organization_id` → runtime undefined. Mitigation: `tsc` after removing the type fields will flag consumers; also `grep -rn "organization" src`.
**Acceptance:** login works for SUPER_ADMIN whose role/assignment has `organization_id = NULL` (the previously broken case) and for ADMIN; JWT has no org claim; `/api/auth/me` has no org field; `tsc` passes.
**Testing:** unit tests for `verifyAccessToken`, `requirePermission`; smoke A-01…A-06.

---

## P5 — RBAC API

**Objective:** RBAC endpoints are organization-free; rules preserved.

**Tasks**
1. `src/app/api/rbac/_lib.ts`: remove `organization_id` from `RbacActor`; `audit()` stops inserting `organization_id`; `roleVisibleTo()` → SUPER_ADMIN sees all, ADMIN sees all non-system roles (or roles it may delegate to — match current intent in `docs/RBAS.md`); grants query drops `dr/tr.organization_id = $1` (keep `delegator_role_id = actor.roleId`); `isSuperAdmin/isAdmin` compare role **code**.
2. For each of the 15 route files listed in `ARCHITECTURE.md §3.2`: remove `organizationId` query/body params, `"Organization context is missing"` branches, `LEFT JOIN core.organizations` and `organization_name` fields, `organization_id` in INSERT column lists. Keep validation, transactions, audit calls.
3. Swap `requireActor()` for `requirePermission("<code>")` per route using permission codes from the seed (e.g. `rbac.roles.read`, `rbac.roles.create`…; define list in P2-05).
4. Reformat touched minified files to one statement per line (no logic change in the same commit as reformatting — separate commits).
5. Remove `route copy.ts` duplicates under `rbac/role-permissions/**` after diffing them against the real `route.ts`.
6. Update Swagger JSDoc params on each route.

**Dependencies:** P4. **Independent:** each route file can be done in parallel once `_lib.ts` is done.
**Risks:** ADMIN visibility rule change widens/narrows access — write the rule in `ARCHITECTURE.md` first.
**Acceptance:** `grep -rn "organization" src/app/api/rbac` returns nothing; every RBAC smoke case passes as SUPER_ADMIN, ADMIN (limited by grants), and GUARD (403).
**Testing:** smoke R-01…R-12; unit tests for `validatePermissionAssignment`.

---

## P6 — Company & user-management API (replace `/api/organizations`)

**Objective:** company profile/settings via a single-org API; user management in one namespace.

**Tasks**
1. Create `src/app/api/company/route.ts` (GET profile, PATCH profile — SUPER_ADMIN or `company.update`), reusing validation from `organizations/[organizationId]/route.ts` + `repository.ts`.
2. Create `src/app/api/company/settings/route.ts` (GET/PUT) by porting `organizations/[organizationId]/settings/route.ts` to `core.app_settings` (same key/value logic, no org param).
3. Create `src/app/api/company/statistics/route.ts` by porting `organizations/[organizationId]/statistics/route.ts` (count users by status from `core.users` instead of `user_organizations`).
4. `src/app/api/admin/users/users.repository.ts`: remove `user_organizations`/`organizations` joins and `organization_*` fields; `users.types.ts` likewise.
5. Move the useful endpoint *specs* from stubbed `organizations/[organizationId]/users/**` (bulk, import/export, suspend, unlock, send-setup-email, resend-verification, sessions, password-reset…) into the `/api/admin/users/**` backlog (TASKS P6-06) — do not implement them in this project phase unless already planned.
6. Delete `src/app/api/organizations/**` and `src/app/api/users/me/organizations/route.ts` (after P7 no longer calls them).
7. Swagger: replace "Organizations Management" / "User Management - Organization" tags in `src/lib/swagger/swagger.config.ts` with "Company" and a single "User Management".
8. Email: delete `templates/organization/organization-created.template.ts` (unused); reword `invitation.template.ts` to company wording.

**Dependencies:** P3 (tables), P4 (auth helpers). **Independent of:** P5.
**Risks:** frontend still calling old endpoints → do deletion (6) only after P7-03.
**Acceptance:** `/api/company*` work with permissions; `/api/organizations*` return 404; no `user_organizations` reference in `src/`.
**Testing:** smoke C-01…C-06.

---

## P7 — Frontend

**Objective:** no organization concepts in the UI.

**Tasks**
1. `src/constants/apiEndpoints.ts`: replace `ORGANIZATION` block with `COMPANY: { GET_PROFILE, UPDATE_PROFILE, GET_SETTINGS, UPDATE_SETTINGS, GET_STATISTICS }`.
2. Build `/system-settings` (currently placeholder `src/app/(dashboard)/(admin)/system-settings/page.tsx`) with tabs **Company profile** and **Settings**, reusing components/hook logic from `organization-management/organization-settings/` and `organization-forms/`.
3. Remove `src/app/(dashboard)/(admin)/organization-management/**`; remove sidebar entry `organizationManagement` in `src/layout/app-layout/sidebar/data.tsx` and the key in `src/messages/en.json`.
4. Remove `src/redux/slices/organization/*` and its registration in `src/redux/store.ts`; remove `organizationId` from `authSlices.ts` initial state/actions and any dispatch sites.
5. RBAC UI (`src/app/(dashboard)/(admin)/role-permission-management/**`): in `types/rbac.ts` drop `scope: "global" | "organization"` and `organizationId`; update `mock-data/index.ts`, `role-form-dialog.tsx`, `role-details-workspace.tsx`, `delegation-form-dialog.tsx`, `permission-grant-form-dialog.tsx`, `delegations-panel.tsx`, `permission-grants-panel.tsx`, `roles/page.tsx`, `role-inheritance/page.tsx`, `modules/page.tsx`, `overview/page.tsx`. (Wiring the RBAC UI to the real API is a separate feature track; do not mix it into this change.)
6. Header: show company name/logo from `/api/auth/me` (`company` field) if desired; remove any org display in user dropdown.

**Dependencies:** P4 (types), P6-1..3 (company API). **Independent:** 7.5 can start after P5 API shape is fixed.
**Risks:** hidden references in template demo components — rely on `tsc` + grep.
**Acceptance:** `grep -rni "organization" src --include=*.tsx --include=*.ts` returns only intended matches (none in app code); `/organization-management` 404; `/system-settings` edits company profile and persists; build passes.
**Testing:** manual checklist M-01…M-08.

---

## P8 — Database contract (apply 0005)

**Objective:** remove organization structures from the DB.

**Tasks**
1. Verify live constraint/index names (`\d+` each table) and adjust `0005_single_org_contract.sql`; re-run pre-checks; confirm no code references (`grep -rn "organization_id\|user_organizations\|core.organizations" src`).
2. Backup + test restore. Apply on staging, run full regression; soak **2 weeks** (D14).
3. Apply on production in a maintenance window.

**Dependencies:** P4–P7 deployed to the target environment. **Risk:** irreversible except via restore.
**Acceptance:** tables/columns gone; app regression green; `schema_migrations` shows 0005.

---

## P9 — Cleanup & documentation

**Tasks**
1. Mark `docs/tables.sql` and `src/lib/db/tables/RBAC_TABLES.sql` as superseded (header) or move to `docs/archive/`; delete multi-org demo seed `src/lib/db/query/securegatecontrol_rbac_dummy_seed.sql` (replaced by `db/seeds`).
2. Remove `src/app/api/admin/users/SUPER_ADMIN.txt`-style notes and the SQL notes at the bottom of `admin/users/route.ts` (moved into seeds/scripts).
3. Update `docs/Modules/009_Organization_Management.md` (currently empty) → rename/replace with `017_System_Settings.md` company section; update `docs/RBAS.md`, `docs/Role_and_Responsibility.md`, `docs/API-Architecture/*` org sections; update `README.md` (setup, env, migrate, seed, first admin).
4. Update `AGENTS.md` path and add pointer to `CLAUDE.md`.
5. Remove stray `tsconfig.*.tsbuildinfo` from repo.

**Dependencies:** P8 (for 9.1). **Acceptance:** a new developer can set up from README alone.

---

## P10 — Validation & release

**Tasks**
1. Full checks: `tsc`, lint, build, unit tests, smoke script, manual checklist (`TESTING.md`).
2. Security review: proxy coverage, every API route has an auth check (script: list `src/app/api/**/route.ts` without `requireUser|requirePermission|requireActor` except allowed public routes), no secrets, cookies flags.
3. Release notes in `CHANGELOG.md`; deployment steps: backup → migrate (expand) → deploy → revoke sessions → verify → (later) contract.

**Acceptance:** all TASKS items checked with evidence; owner sign-off.

---

## Out of scope (next roadmap, after this conversion)
Wiring RBAC UI to API; User Management UI + `/api/admin/users/*` implementation; Change Password / My Sessions / Audit Logs pages; domain modules (Buildings → Gates/Devices → Employees/Credentials → Visitors → Gate Control with shared MQTT client → Live Monitoring → Access Logs/Reports → Dashboard). All built on the single-org rules in `CLAUDE.md`.
