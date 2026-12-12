# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Newest first. Reference TASKS IDs.

## [Unreleased]

_Nothing yet._

## [0.2.0] - 2026-12-12 — Single company

Release status: **prepared, not deployed.** Verified on the dev database (all migrations `0000`–`0005` applied) and on
scratch test databases; staging (P8-02, 2-week soak) and production (P8-03) are still open. `package.json` still says
`0.1.0` — bump it when the release is tagged.

### Summary
- SecureGate is now a **single-company** application: the organization layer (tables, columns, JWT claim, API, pages,
  Redux state) is gone. Company identity lives in `core.company_profile`, app configuration in `core.app_settings`,
  both edited under **System Settings** (`/system-settings`, API `/api/company*`).
- Authorization uses **permission codes** (`requirePermission`, 86 codes seeded, `docs/ARCHITECTURE.md` §8) instead of
  role names; every API handler checks auth first (`npm run audit:api-auth`); one active role per user (D10).
- Security fixes: private-by-default page proxy, authenticated + audited gate commands, login that reveals nothing
  before the password check, lockout after 5 failures, leaked MQTT/DB credentials removed from the tree.
- Tooling: versioned SQL migrations and idempotent seeds (`db/`), `create-super-admin`, Vitest unit tests, API smoke
  suite (`npm run smoke`), API auth audit, rewritten `README.md`.

### Breaking changes
- **Everyone must log in again**: migration `0004` revokes all sessions (D8). JWTs no longer carry `organizationId`;
  `userRole` is the role **code**.
- **Removed API**: `/api/organizations/**` (incl. its per-organization user stubs) and `/api/users/me/organizations` →
  404. Use `/api/company`, `/api/company/settings`, `/api/company/statistics`, `/api/admin/users`.
- **Removed page**: Organization Management (`/organization-management`, sidebar entry) → replaced by System Settings.
- **Response shapes**: no `organization_id` / `organization_name` / `organizationId` fields anywhere (`/api/auth/me`,
  `/api/admin/users`, `/api/rbac/**`); `/api/auth/me` adds `company`, `permissions`, `is_super_admin`.
  `POST /api/led` answers `{ status, message, data }` instead of `{ success, error }`.
- **Permissions instead of role names**: a role only gets access through its permission codes — run `npm run db:seed`
  so SUPER_ADMIN / ADMIN / operational roles get their defaults; custom roles need permissions assigned.
- **Schema** (`0005`, destructive): organization tables/columns, `migration_archive` and the delegation trigger are
  dropped. Rollback only by restoring the pre-0005 backup.

### Deployment notes
- **Two-step rollout (D14).** `npm run db:migrate` applies *every* pending file and has no "up to" option, so a server
  that receives this tree with `0005` pending applies the destructive contract migration immediately. Either deploy
  step 1 from a build that does not contain `db/migrations/0005_single_org_contract.sql`, or add a target option to
  `scripts/migrate.mjs` first (open item in TASKS P10-03). Step 1 = code + `0001`–`0004` + seed; step 2 (≥ 2 weeks
  later, after P8-02) = `0005` with the runbook below.
- **All users must log in again after this release.** Migration `0004_revoke_sessions_single_org.sql` (P4-08, decision D8) revokes every existing session, because tokens issued before the single-organization change carry an organization claim and the role name. Announce the forced re-login to users before the deploy.
- Deploy order: back up the database → deploy the code → `npm run db:migrate` (applies `0004`; `0001`–`0003` first if not yet applied) → `npm run db:seed`. `0004` has no down section; rolling back means redeploying the previous code, after which users log in again.
- Existing databases need `node scripts/migrate.mjs --mark-applied 0000_baseline.sql` once before the first `db:migrate` (DATABASE.md §2).
- **New, empty databases:** the first `db:migrate` stops at `0005` (`core.company_profile has 0 rows`, fully rolled back) — run `npm run db:seed`, then `npm run db:migrate` again (README step 3; TASKS P9-03).
- **Contract migration `0005` is destructive** (drops all organization columns/tables and `migration_archive`). Ship it in its own release, after the P4–P7 code has run on staging for 2 weeks (D14); follow the runbook below.

#### Runbook — contract migration `0005_single_org_contract.sql` (production; P8-03)
**DESTRUCTIVE: the only rollback is a restore.** Run only after P8-02 (staging, 2-week soak, D14) is green. Applied on the dev DB 2026-12-12 with exactly these steps.

*Before the window*
1. Confirm the release with the P4–P7 code is already live and has run cleanly (0005 removes columns that older code reads). The database must show `0000`–`0004` applied and only `0005` pending: `npm run db:migrate:status`.
2. Announce a short maintenance window (the app is stopped during the migration).
3. Check free disk space for a full dump and know who can restore (DB credentials with CREATEDB).

*Backup*
4. Stop the application (no writes between dump and migration).
5. `pg_dump -Fc "$DATABASE_URL" -f backups/pre_0005_prod_<YYYYMMDD_HHMMSS>.dump`. Copy the file off the server.
6. Restore test into a throwaway database: `createdb sgc_restore_check && pg_restore --no-owner -d sgc_restore_check backups/pre_0005_prod_….dump`; compare row counts of every table in `core`, `rbac`, `auth`, `audit`, `migration_archive`, `public` with production (must be identical); `dropdb sgc_restore_check`. **Do not continue if the restore fails or counts differ.**

*Pre-checks*
7. `psql "$DATABASE_URL" -X -f db/checks/single_org_prechecks.sql` (read-only): check 1 shows only `IFSS-GROUP-00001`, checks 2–7 return no rows. Any hit → stop and resolve in TASKS P2-03 first.

*Migrate*
8. `npm run db:migrate` → `Applying 0005_single_org_contract.sql ... done`. It runs in one transaction; if the guard (`0005 aborted: …`) or any statement fails, nothing changed — fix the cause, then rerun.
9. `npm run db:migrate:status` → `6 applied, 0 pending`.

*Verify*
10. Read-only checks (each must return 0 rows / 0):
    - `SELECT table_schema, table_name, column_name FROM information_schema.columns WHERE column_name ILIKE '%organization%';`
    - `SELECT table_schema, table_name FROM information_schema.tables WHERE table_name ILIKE '%organization%';`
    - `SELECT count(*) FROM information_schema.schemata WHERE schema_name = 'migration_archive';`
    - Only trigger left: `trg_validate_user_role_scope … BEFORE INSERT OR UPDATE OF user_id, role_id` (`SELECT tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal;`).
    - Row counts of the surviving 22 tables equal the step-6 counts (only `public.schema_migrations` +1).
11. Start the application. Smoke: `npm run smoke -- --only S,C` (C-06: old organization endpoints 404); log in as SUPER_ADMIN, open `/system-settings`, `/user-management`, `/role-permission-management/roles`; watch the server log for `does not exist` errors.

*Rollback (only by restore)*
12. Stop the application.
13. `dropdb <prod_db>` (or rename it for forensics: `ALTER DATABASE <prod_db> RENAME TO <prod_db>_failed_0005`), `createdb <prod_db>`, `pg_restore --no-owner -d <prod_db> backups/pre_0005_prod_….dump`.
14. `npm run db:migrate:status` → `5 applied, 1 pending` (0005 pending again); re-run the step-10 checks expecting the organization objects back and the step-6 row counts.
15. Start the same application version (the P4–P7 code works on the pre-0005 schema). Writes made between step 8 and step 12 are lost — record the window. Do not run `node scripts/migrate.mjs --down 0005…`; it refuses (no down section).

### Changed
- P9-01/P9-03: old schema files and multi-organization design notes moved to `docs/archive/` with a "Superseded by db/migrations" header (`RBAC_TABLES.sql`, `AUTH.sql` with personal data replaced, `CompleteDatabaseArch.md`, `RABC_TABLES.md`, `RBAC_Architecture.md`, `user_management_multi_org_spec.md`); `README.md` rewritten (setup from scratch); new `docs/Modules/017_System_Settings.md`; `AGENTS.md` points to `CLAUDE.md`; `CLAUDE.md` describes the finished single-company rules.
- Smoke R-12/C-02/C-03 read `audit_logs.organization_id` via `to_jsonb()`, so they pass before and after 0005.
- P7-07: security-alert email says "contact your system administrator"; no "organization" left in application `.ts/.tsx`; `capture-baseline.mjs` captures `/api/company` and `/api/company/settings`.
- P6-04/P6-05/P6-08: `GET /api/admin/users` without organization join or fields, guarded by `users.read` (POST by `users.create`) instead of role names; Swagger tags "Company", one "User Management" and "Organizations (deprecated)" (old tags gone); invitation email moved to `templates/users/` with company wording, unused `organization-created` template deleted.
- P5-08…P5-11: every `/api/rbac/**` handler checks `requirePermission(<rbac.* code>)` first (`requireActor()` removed); `/api/led` requires `gate.control`; ADMIN limits apply to any non-SUPER_ADMIN holder; duplicate `route copy.ts` files removed; RBAC Swagger and code free of organization; smoke R-11/R-12 and a static route-permission unit test.
- P5-04…P5-07: delegation, permission-grant, role-inheritance and permission roles/impact routes without organization — no `organizationId` params or organization checks; delegation responses via `delegationColumns()` (no `organization_id`); delegation uniqueness is (delegator_role_id, target_role_id) → 409. ADMIN reads all links but cannot create, change or remove one that involves a system role (403). Reformat-only commit `966e5e8` first. Smoke R-06…R-10.

### Removed
- P9-01/P9-02: `src/lib/db/query/securegatecontrol_rbac_dummy_seed.sql` (replaced by `db/seeds/`), `src/app/api/admin/users/SUPER_ADMIN.txt` (merged into `docs/API-Architecture/user_management.md`); `tsconfig.tsbuildinfo` no longer tracked (P9-05).
- P6-07: `/api/organizations/**` (incl. the user stubs) and `/api/users/me/organizations`; Swagger tag "Organizations (deprecated)". Use `/api/company*` and `/api/admin/users`.
- P7-05: organization scope from the RBAC UI (types, mock data, role/delegation/grant/inheritance dialogs, filters, columns, details); mock roles renamed to `SUPER_ADMIN` / `ADMIN`. The UI is still mock-driven.
- P7-03/P7-04: organization-management pages, their sidebar entry and `en.json` key, `API_ENDPOINTS.ORGANIZATION`, and the organization Redux slice (the `/api/organizations/**` routes stay until P6-07).

### Fixed
- P9-02 (part): removed the pasted SQL notes from `admin/users/route.ts`; the app now compiles and `tsc` type-checks the project (build still fails on 41 empty route files — see TASKS notes).
- P5-08: `PATCH /api/rbac/roles/{id}/status` returned and audited `organization_id` (`RETURNING *`); five role handlers parsed params before the auth check.
- P5-06: role-inheritance cycle check (POST and validate) walked the wrong way — it accepted real cycles and refused harmless redundant links; POST's recursive query could loop on cyclic data. Now checks whether the child is already an ancestor of the parent, with `UNION`.
- P5-02/P5-03: role routes (`rbac/roles`, `roles/[roleId]`, `roles/[roleId]/users`, `roles/[roleId]/delegations`, `roles/permission-matrix`) without organization — no `organizationId`/`scope` params, no `organization_id`/`organization_name` in responses (explicit `ROLE_COLUMNS`), INSERT without `organization_id`. ADMIN can create, edit, deactivate and delete custom roles; system roles stay read-only to ADMIN. Custom roles can be deleted again (the "global role" block is gone). Fixed: ADMIN 500 on role users, missing `forbidden` import. Reformat-only commit `bee38f9` first. Smoke R-01..R-05.
- P5-01: `rbac/_lib.ts` without organization — `RbacActor` has no `organization_id`, `audit()` stops writing it, `isSuperAdmin`/`isAdmin` compare role codes, grant check matches only `delegator_role_id = actor.roleId`. New ADMIN rule (ARCHITECTURE.md §9, D16 proposed): ADMIN sees every role, changes only non-system roles (`canModifyRole`). Unit tests `tests/unit/rbac/lib.test.ts`. Route files still reading `actor.organization_id` (25 tsc errors) are fixed in P5-02..07.
- P4-08: migration `0004_revoke_sessions_single_org.sql` revokes all sessions at cut-over (applied on dev); smoke A-06 (`--save-sessions` before the cut-over, old cookies rejected afterwards, fresh login per role). Planned contract migration renumbered `0004` → `0005` in the docs.
- P4-07: new `src/lib/auth/authorize.ts` — `requireUser()`, `hasPermission()`, `requirePermission(code | code[], { all })`, `getEffectivePermissions()` (role + ancestor roles via `role_inheritance`, cycle-safe, active permissions/modules only, cached per request); SUPER_ADMIN by role code. `requireActor()` and `requireRole()` now delegate to it (same responses/redirects). Unit tests: mocked + real-SQL (`AUTHZ_TEST_DATABASE_URL`); smoke A-05.
- P4-01…P4-06: identity without organization — JWT has no `organizationId` and `userRole` is the role **code**; `getCurrentUser()` returns `role` (code) + `roleName`, no organization filter; login no longer looks up organizations; `/api/auth/me` drops `organization_id`, adds `role_name` and `company { name, logoUrl }` from `core.company_profile`; organization fields removed from the user/auth Redux types and slices; role checks in `rbac/_lib.ts`, `admin/users/route.ts` and the `(admin)` layout compare role codes. `/api/rbac` actor is unscoped (`organization_id: null`) until P5. Smoke A-01…A-04 added (A-04 skips: register API not implemented).

### Security
- P10-02: the 10 unauthenticated stub handlers under `/api/admin/users/{userId}/**` now check their backlog permission code first and answer 501 (they used to run unauthenticated and fail with 500); `GET /api/docs` (OpenAPI JSON) requires a login in production, like the `/api-docs` page. New `scripts/audit-api-auth.mjs` (`npm run audit:api-auth`): 0 handlers without auth.
- P1-03/P1-04: login no longer reveals whether an email exists or the account status — unknown email, wrong password and locked account return the same 401 ("Invalid email or password."), with a dummy bcrypt compare for unknown emails; status is checked only after the password (403). Role is chosen deterministically (oldest active assignment of an active role). Accounts lock for 15 minutes after 5 failed passwords; success resets the counter and sets `last_login_at`. `login.repository.ts` returns rows/null instead of HTTP responses.
- P1-02: `POST /api/led` now requires a logged-in SUPER_ADMIN/ADMIN (`requireActor()`, interim until P5-08), validates the body with `readJson()`, returns `jsonResponse` 400/401/403/503, and writes a `DEVICE_COMMAND_SENT` audit row after each published command. Response shape changed from `{ success, error }` to `{ status, message, data }`.
- P1-01: `src/proxy.ts` is now private by default — only `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` (and `/api-docs` outside production) are public; logged-in users are sent from `/login`/`/register` to `/dashboard`. Matcher fixed so `/api-docs` is no longer skipped by the `api` exclusion. S-01 (26/26) and S-02 (8/8) pass. `/`, `/about`, `/contact` now require login.
- P0-02: deleted `src/lib/mqtt/password.txt` (MQTT credentials); removed the PostgreSQL password from `.vscode/settings.json` (SQLTools now prompts). Old values remain in git history — credentials must be treated as leaked and rotated.

### Added
- P8-01: `db/migrations/0005_single_org_contract.sql` — destructive contract migration (drops all organization columns/tables and `migration_archive`; guard aborts on unexpected data). Owner sign-off 2026-12-12; **applied to the dev DB only** (backup `backups/pre_0005_dev_20261212_122840.dump`); staging (P8-02) and production (P8-03) pending.
- P7-06: sidebar header shows the company name (and logo when `logo_url` is set) from `GET /api/auth/me`, falling back to `NEXT_PUBLIC_APP_NAME` / "SecureGateControl"; new `company` Redux slice.
- P7-01/P7-02: `/system-settings` page with "Company profile" and "Settings" tabs on `/api/company` and `/api/company/settings` (edit controls follow `company.update` / `settings.read` / `settings.update`); `API_ENDPOINTS.COMPANY`; `GET /api/auth/me` now also returns `permissions` (effective codes) and `is_super_admin` for UI decisions; `userCan()` client helper; `systemSettings` texts in `en.json`.
- P6-06: `docs/API-Architecture/user_management.md` — backlog of 34 `/api/admin/users/**` operations taken from the stub `organizations/[id]/users/**` routes (not implemented); smoke C-05.
- P6-01…P6-03: `/api/company` (GET any logged-in user, PATCH `company.update`), `/api/company/settings` (GET `settings.read`, PUT `settings.update`, on `core.app_settings`) and `/api/company/statistics` (`users.read`, counts from `core.users`); writes audited; Swagger tag "Company"; smoke C-01…C-04; validation unit tests. `/api/organizations/**` unchanged until P7.
- P0-09: test layers. **New dev dependency `vitest`** (reason: unit tests for auth/RBAC helpers during the single-org conversion — decision D9; no runtime impact). `vitest.config.ts`, `tests/unit/auth/jwt.test.ts` (15 cases: round-trip, wrong secret, tampered, expired, issuer/audience, missing/invalid claims, missing secret), `scripts/smoke.mjs` (case IDs from TESTING.md, `--only S,A,R,C`, `--list`; S-01…S-06 implemented, others reported as not implemented), `.env.test.example`, npm scripts `test` and `smoke`; dev-user generator adds inactive and lockout test accounts; TESTING.md §1.1–1.2 on building the test DB.
- P3-01/P3-02/P3-03: migrations 0001–0003 applied to the dev DB after a fresh backup (test orgs, demo users and duplicate SUPER_ADMIN removed and archived; `core.company_profile` = IFSS; single-org unique indexes in place); `scripts/capture-baseline.mjs --out <folder>`; anonymous API responses identical before/after (`docs/testing/after-expand/`). Logged-in regression still pending (no test credentials).
- P2-05: `db/seeds/0001_reference_data.sql` (company profile for fresh installs, 17 modules, 86 permission codes, roles SUPER_ADMIN/ADMIN/SUPERVISOR/GUARD/DATA_ENTRY_OPERATOR with default permissions; idempotent), `scripts/create-super-admin.mjs` (`npm run db:create-super-admin`), `scripts/generate-dev-users-seed.mjs` + `npm run db:seed:dev` (dev-only users from `TEST_*` env, bcrypt hashes, generated file gitignored); permission code list in ARCHITECTURE.md §8; `TEST_SUPERVISOR_*`/`TEST_DATA_ENTRY_*` in `.env.example`. No new dependencies (bcryptjs, pg already present).
- P2-04: migrations `0001_single_org_data_cleanup.sql` (approved P2-03 R1–R3: demo users, duplicate SUPER_ADMIN, 15 test orgs; rows archived in `migration_archive`, reversible), `0002_company_profile_expand.sql` (`core.company_profile`, `core.app_settings`) and `0003_rbac_single_org_expand.sql` (nullable org columns, single-org unique indexes incl. one active role per user, org-free trigger functions); migrate → down → migrate verified on a restored scratch DB. Not applied to dev. Contract migration renumbered to 0004 (decision D15).
- P2-02/P2-03: `db/checks/single_org_prechecks.sql` (read-only DATABASE.md §6 checks, company `IFSS-GROUP-00001`); dev results and a proposed cleanup (R1–R4: delete 10 demo users, the duplicate global `SUPER_ADMIN` role and 15 test organizations) recorded in `docs/TASKS.md`. Nothing executed; P2-03 blocked on owner approval.
- P2-01: migration tooling — `db/migrations/0000_baseline.sql` (live schema snapshot), `scripts/migrate.mjs` (`--status`, `--mark-applied`, `--down`, history in `public.schema_migrations`), `scripts/seed.mjs`, npm scripts `db:migrate`, `db:migrate:status`, `db:seed`. No new dependency (uses `pg`). Baseline marked as applied on the dev DB; nothing else applied.
- P0-07: owner decisions recorded (ARCHITECTURE.md §6): D3 keep SUPER_ADMIN + ADMIN, D8 revoke sessions at cut-over, D9 Vitest, D10 one active role per user, D11 company `IFSS-GROUP-00001`, D12 timezone `Asia/Kolkata`, D13 all other orgs are deletable test data, D14 2-week staging soak. PLAN/DATABASE/TASKS/TESTING/CLAUDE.md updated accordingly; new task P0-09 (Vitest setup).
- P0-04/P0-05: live DB backup + verified restore (row counts identical, 22 tables); live schema dumped and compared with `RBAC_TABLES.sql`/`docs/tables.sql` — results and real constraint/index names in `docs/DATABASE.md` §1.1–1.2. Found an undocumented org trigger on `rbac.role_delegations` that the planned migrations must handle. Dumps stay in gitignored `backups/`.
- Documentation for the single-organization conversion: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/PLAN.md`, `docs/TASKS.md`, `docs/TESTING.md`, this changelog. No application code or database changes yet.
- P0-01/P0-03/P0-06: `baseline` commit; `.gitignore` now keeps `.env.example` and ignores `backups/` and nested `node_modules`; `.env.example` with all 18 env vars (placeholders); baseline check results recorded in `docs/TASKS.md` Notes (tsc 11 errors, lint 12 errors/57 warnings, build fails on SQL pasted in `api/admin/users/route.ts`).
