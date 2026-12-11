# Claude Code prompts — single-organization conversion

Paste the prompts into Claude Code **one at a time, in order**. Wait for each one to finish, review its report, commit, then send the next one.
Each prompt matches task IDs in `docs/TASKS.md` and phases in `docs/PLAN.md`.

## How to use this file

1. Before Prompt 1, unzip `single-org-docs.zip` at the project root and put this file in `docs/`.
2. After every prompt:
   - Read the report Claude Code gives you.
   - Run the app yourself (`npm run dev`) and check that login still works.
   - Commit: `git add -A && git commit -m "<task IDs>: <summary>"`.
3. If something goes wrong, use the **Fix prompt** or **Rollback prompt** at the end of this file. Don't continue to the next prompt until the current one passes.
4. 🧑 marks steps that need you to do something (database access, secrets, decisions). Claude Code can't do those parts for you.

Every prompt below already includes this standard ending, so you don't need to add it:

> Follow CLAUDE.md. Only do the tasks named here. Don't start the next phase. When done: run `npx tsc --noEmit` and `npm run lint`, update `docs/TASKS.md` (mark Done only if the acceptance check really passed, with evidence in Notes), add a line to `CHANGELOG.md`, then give me a short report: files changed, checks run with results, anything you could not do, and what I must verify by hand.

---

## Stage A — Understand and set up

### Prompt 1 — Read and confirm (no code changes)

```
Read CLAUDE.md, docs/ARCHITECTURE.md, docs/PLAN.md, docs/DATABASE.md, docs/TASKS.md and docs/TESTING.md.
Then check them against the actual code. Do NOT change any source file.

1. Verify every file path mentioned in PLAN.md exists (ignore files PLAN says will be created).
2. Run: grep -rn "organization" src --include=*.ts --include=*.tsx -l and compare with the inventory in ARCHITECTURE.md §3. List anything the docs missed.
3. Tell me if anything in the docs is wrong or out of date compared with the code.

Report only. If you find doc errors, propose exact corrections but don't apply them yet.
```

### Prompt 2 — Git baseline and env template (P0-01, P0-03, P0-06)

```
Do tasks P0-01, P0-03 and P0-06 from docs/TASKS.md.

- P0-01: if there is no git repo, run git init. Add to .gitignore: .env*, !.env.example, *.tsbuildinfo, backups/, node_modules. Make one commit named "baseline" with the current code.
- P0-03: create .env.example listing every environment variable the code reads (search for process.env.X and requiredEnv("X") under src). Use placeholder values only, never real ones. Add a short comment per variable.
- P0-06: run npm ci (or npm install if there is no lock file issue), npx tsc --noEmit, npm run lint, npm run build. Do NOT fix any errors. Record the error counts and the main error types in the Notes section of docs/TASKS.md as the baseline.

Do not change any application source code.
Follow CLAUDE.md. Only do the tasks named here. When done: update docs/TASKS.md with evidence, add a CHANGELOG.md line, and report files changed, checks run, and anything I must verify by hand.
```

### Prompt 3 — Remove secrets from the source tree (P0-02) 🧑

> 🧑 **Before sending:** change the MQTT broker password (and any other password found in `src/lib/mqtt/password.txt`) on the broker itself, and put the new values in `.env.local`.

```
Do task P0-02 from docs/TASKS.md.

I have already rotated the credentials and put the new values in .env.local.
1. Search the whole repo (not only src/lib/mqtt/password.txt) for hardcoded secrets: passwords, tokens, connection strings, private keys, SMTP credentials. List each location with file and line, but do NOT print the secret values in your report.
2. Delete src/lib/mqtt/password.txt. If it contains setup instructions that are not secrets, move those instructions (without secrets) into src/lib/mqtt/mqtt_setup.md.
3. For any other hardcoded secret you find, replace it with an environment variable and add that variable to .env.example.
4. Confirm the MQTT code reads only from environment variables.

Follow CLAUDE.md. Only do this task. When done: update docs/TASKS.md, add a CHANGELOG.md line, and report what you changed and whether the git history still contains the old secrets (it will — tell me the options, don't rewrite history yourself).
```

### Prompt 4 — Database snapshot and backup (P0-04, P0-05) 🧑

> 🧑 **Before sending:** make sure `DATABASE_URL` in `.env.local` points to your **development** database, and that `pg_dump` and `psql` are installed.

```
Do tasks P0-04 and P0-05 from docs/TASKS.md. Read-only on the database: no INSERT, UPDATE, DELETE, ALTER or DROP.

- P0-05: create the folder backups/ (it is gitignored). Run pg_dump -Fc using DATABASE_URL from .env.local into backups/pre_single_org_<date>.dump. Then create a scratch database, restore the dump into it, and compare row counts of all tables in core, rbac, auth and audit between the two. Drop the scratch database afterwards.
- P0-04: run pg_dump --schema-only into backups/live_schema_<date>.sql. Compare it with docs/tables.sql and src/lib/db/tables/RBAC_TABLES.sql: list tables, columns, indexes, constraints and triggers that differ. Write the summary into docs/DATABASE.md section 1, including the real constraint and index names for every object that docs/DATABASE.md section 5 plans to drop.

If you cannot reach the database, stop and tell me exactly which command failed.
Follow CLAUDE.md. When done: update docs/TASKS.md with evidence, add a CHANGELOG.md line, and report.
```

### Prompt 5 — Record decisions (P0-07) 🧑

> 🧑 **Fill in your answers** in the brackets before sending.

```
Do task P0-07. Record these owner decisions in the decision log in docs/ARCHITECTURE.md §6 (change Status from Proposed/❓ to Accepted or Rejected) and anywhere else in the docs that depends on them:

- D3 Keep both SUPER_ADMIN and ADMIN roles: [YES / NO – merge into ADMIN]
- Can one user have more than one active role: [YES / NO]
- Company code of the organization to keep: [IFSS-GROUP-00001 or other]
- Default company timezone: [Asia/Kolkata or other]
- D8 Revoke all sessions at cut-over (everyone logs in again): [YES / NO]
- D9 Add Vitest as a dev dependency for unit tests: [YES / NO]
- Are the "Demo Organization" rows only test data that can be deleted: [YES / NO]
- Soak period on staging before the final destructive migration: [e.g. 1 week]

Update docs/PLAN.md, docs/DATABASE.md and docs/TASKS.md wherever these answers change a task. Documentation only — no source code changes.
Follow CLAUDE.md. When done: add a CHANGELOG.md line and report what changed in the docs.
```

### Prompt 6 — Regression baseline (P0-08)

> 🧑 Make sure the dev server can start and you know the login details for one user of each role.

```
Do task P0-08 from docs/TASKS.md.

Create scripts/capture-baseline.mjs (Node 20, built-in fetch, no new dependency). It should:
- read BASE_URL and test users' emails/passwords from environment variables (document them in .env.example as TEST_SUPERADMIN_EMAIL etc.; never hardcode credentials);
- log in as each user, keep the cookie, and call: GET /api/auth/me, GET /api/rbac/roles, GET /api/rbac/permissions, GET /api/rbac/modules, and the organization settings GET endpoint the UI uses today;
- save each response (status + JSON body, with tokens and timestamps masked) to docs/testing/baseline/<role>/<endpoint>.json.

Run it against the dev server and commit the output files. Do not change application code.
Follow CLAUDE.md. When done: update docs/TASKS.md, add a CHANGELOG.md line, and report.
```

---

## Stage B — Security fixes (P1)

### Prompt 7 — Protect all pages in proxy.ts (P1-01)

```
Do task P1-01 from docs/TASKS.md. Read src/proxy.ts and src/layout/app-layout/sidebar/data.tsx first.

Change src/proxy.ts from "protect a list of private routes" to "everything is private except an explicit public list":
- Public: /login, /register, /forgot-password, /reset-password, /verify-email, and static assets already excluded by the matcher. Decide /api-docs: keep public only when NODE_ENV !== "production".
- Not logged in on a private page → redirect to /login?callbackUrl=<path> (keep current behaviour and invalid-cookie cleanup).
- Logged in and visiting /login or /register → redirect to /dashboard.
- Keep /api routes out of the proxy (they do their own checks) as today.

Then do smoke cases S-01 and S-02 from docs/TESTING.md by hand with curl against the dev server (every path in sidebar/data.tsx that belongs to this app, not the template demo links), and paste the results into the TASKS Notes.
Follow CLAUDE.md. Only this task. When done: tsc, lint, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 8 — Secure the hardware endpoint (P1-02)

```
Do task P1-02 from docs/TASKS.md for src/app/api/led/route.ts.

- Require an authenticated user before doing anything. For now use requireActor() from src/app/api/rbac/_lib.ts (it will be replaced by requirePermission in a later phase — leave a TODO comment with task ID P5-08).
- Parse the body with readJson(); return 400 for invalid JSON or invalid command.
- After a successful publish, write an audit row with audit() (action "DEVICE_COMMAND_SENT", entity_type "mqtt.led", new_values { command, topic }).
- Return 401/403/400/503 with the existing jsonResponse format.
- Update the Swagger comment block (add security and the new responses).

Do not change src/lib/mqtt/*. Test S-03 with curl (logged out → 401, logged in admin → 200 if a broker is available, otherwise 503) and record the results.
Follow CLAUDE.md. Only this task. When done: tsc, lint, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 9 — Harden login (P1-03, P1-04)

```
Do tasks P1-03 and P1-04 from docs/TASKS.md. Files: src/app/api/auth/login/route.ts, login.repository.ts, login.types.ts.

P1-03:
- Repository functions must return the row or null (or throw on DB error). Remove every jsonResponse/NextResponse from login.repository.ts.
- Order: find user by lower(email) → if not found, run bcrypt.compare against a fixed dummy hash (to keep timing similar) → 401 generic. Compare password BEFORE checking status. Wrong password or unknown email → identical 401 body: { status: false, error: "Invalid email or password." }.
- After the password is correct: non-ACTIVE status → 403 with a neutral message.
- Pick the role deterministically: active, not expired, ORDER BY assigned_at ASC LIMIT 1, joined to an active role. No role → 403.
- Fix the validation message that mentions "confirm password".
- KEEP the organization lookup for now (it is removed in P4-03), but make it null-safe: if the user_role has no organization, set organizationId to null instead of crashing.

P1-04: use core.users.failed_login_attempts and locked_until. Increment on wrong password; after 5 failures set locked_until = NOW() + 15 minutes (put both numbers in constants at the top of the file); reject logins while locked with the same generic 401; reset counter and set last_login_at on success. Do it with parameterized UPDATEs.

Update the Swagger block. Test S-04, S-05, S-06 with curl and record results.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, update TASKS.md, CHANGELOG.md, and report.
```

---

## Stage C — Database preparation (P2, P3)

### Prompt 10 — Migration tooling (P2-01)

```
Do task P2-01 from docs/TASKS.md, following docs/DATABASE.md section 2.

- Create db/migrations/ and db/seeds/.
- Copy backups/live_schema_<date>.sql (from Prompt 4) to db/migrations/0000_baseline.sql, cleaned of owner/privilege lines that would fail on another server.
- Create scripts/migrate.mjs using the existing "pg" package only: reads DATABASE_URL (load .env.local with a tiny parser or node --env-file), creates public.schema_migrations(name text primary key, applied_at timestamptz default now()) if missing, applies pending *.sql files in name order, each inside its own transaction, stops at the first error. Support flags: --status (list applied/pending), --mark-applied <name> (record without running, for 0000 on the existing DB), --down <name> (runs the "-- down" section of a file).
- Create scripts/seed.mjs that runs db/seeds/*.sql in order (idempotent files).
- Add npm scripts: db:migrate, db:migrate:status, db:seed.

Then run: npm run db:migrate:status, mark 0000_baseline.sql as applied on the dev DB, and run status again. Do not apply anything else.
Follow CLAUDE.md. Only this task. When done: tsc, lint, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 11 — Data pre-checks (P2-02, P2-03) 🧑

```
Do tasks P2-02 and P2-03 from docs/TASKS.md. Read-only on the database.

Create db/checks/single_org_prechecks.sql with the queries from docs/DATABASE.md section 6 (replace :'company_code' with the company code recorded in ARCHITECTURE.md §6). Run it against the dev database and paste every result into the Notes section of docs/TASKS.md.

For each check that returns rows, write a proposed resolution under "P2-03 resolution" in TASKS.md (for example: rename duplicate role code X to Y, delete demo organization rows and their roles/assignments, keep oldest active role for user Z). Do not execute any resolution. Mark P2-03 as Blocked waiting for my approval.
Follow CLAUDE.md. When done: update CHANGELOG.md and report the results in a short table.
```

> 🧑 Review the proposed resolutions. Reply in Claude Code with "Approved" or your changes, then continue.

### Prompt 12 — Write expand migrations (P2-04)

```
P2-03 resolutions are approved as written in docs/TASKS.md [or: with these changes: ...].

Do task P2-04 from docs/TASKS.md.
- If any approved resolution changes data (e.g. deleting demo orgs, renaming duplicate codes), put it first in db/migrations/0001_single_org_data_cleanup.sql with a "-- down" section where possible (say clearly if a step cannot be reversed).
- Write db/migrations/0002_company_profile_expand.sql and db/migrations/0003_rbac_single_org_expand.sql based on docs/DATABASE.md sections 3 and 4, using the real company code and the real constraint names recorded in DATABASE.md section 1. Each file has a "-- down" section.
- Renumber the planned contract migration in docs/DATABASE.md to 0004 to match.

Test on a scratch database restored from the latest backup: migrate → down (reverse order) → migrate again. Record the output. Do NOT run on the dev database yet.
Follow CLAUDE.md. Only this task. When done: update TASKS.md, CHANGELOG.md, docs/DATABASE.md, and report.
```

### Prompt 13 — Seeds and first admin script (P2-05)

```
Do task P2-05 from docs/TASKS.md.

1. Create db/seeds/0001_reference_data.sql (idempotent, ON CONFLICT DO NOTHING/UPDATE): rbac.modules for every module in docs/Modules/ and the sidebar; rbac.permissions with codes in the form <module>.<action> (read, create, update, delete, plus special ones like gate.control, rbac.roles.assign) — derive the list from docs/Modules/*.md and the existing /api/rbac routes; system roles SUPER_ADMIN and ADMIN (and the operational roles GUARD, SUPERVISOR, DATA_ENTRY_OPERATOR as non-system roles) with NO organization; role_permissions: SUPER_ADMIN gets all, ADMIN gets everything except system-level ones (list them).
2. Create db/seeds/0002_dev_users.sql only for dev: one user per role, with passwords hashed by bcrypt (generate hashes with a script; never commit plain passwords — put the dev passwords in .env.example as placeholders).
3. Create scripts/create-super-admin.mjs: asks for first name, email and password in the terminal (password hidden), hashes with bcryptjs, inserts the user as ACTIVE with verified email, assigns SUPER_ADMIN — in one transaction, refusing if a SUPER_ADMIN already exists unless --force.
4. Write the permission code list into docs/ARCHITECTURE.md (new section "Permission codes") — later phases use it.

Test on a fresh empty scratch DB: migrate → seed → create-super-admin → log in through the app. Record results.
Follow CLAUDE.md. Only this task. When done: tsc, lint, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 14 — Apply expand migrations to dev (P3-01 → P3-03)

```
Do tasks P3-01, P3-02 and P3-03 from docs/TASKS.md on the DEV database only.

1. Make a new backup with pg_dump -Fc into backups/.
2. npm run db:migrate (applies the cleanup and expand migrations), then db:migrate:status.
3. P3-02: verify core.company_profile has exactly 1 row with the right company, core.app_settings has the former settings, and the new unique indexes exist. Paste query results.
4. P3-03: run scripts/capture-baseline.mjs again into docs/testing/after-expand/ and diff against docs/testing/baseline/. The application code is unchanged, so the responses must be the same (except masked values). Report any difference.

If anything fails, stop and tell me; do not try to fix data by hand.
Follow CLAUDE.md. Only these tasks. When done: update TASKS.md, CHANGELOG.md, and report.
```

> 🧑 P3-04 (staging/production) — do it yourself later with the same commands, or ask Claude Code with the same prompt but naming the environment.

---

## Stage D — Tests (do this before changing auth)

### Prompt 15 — Test setup

```
Set up the test layers described in docs/TESTING.md section 1 (decision D9 is recorded in ARCHITECTURE.md §6).

- If Vitest is approved: add vitest as a devDependency, vitest.config.ts with the @/ path alias, npm script "test". Add a first unit test for src/lib/auth/jwt.ts (create + verify token, wrong secret, expired, missing claims). Mock "server-only".
- Create scripts/smoke.mjs (Node 20 fetch, no dependency): a tiny runner where each case has an ID from TESTING.md section 2, logs PASS/FAIL, exits non-zero on failure; supports --only S,A,R,C to run groups. Implement the S-xx cases now (already fixed in Stage B); add the other IDs as "skipped – not implemented yet".
- Create .env.test.example and document in docs/TESTING.md how to build the test database (migrate + seed + dev users).
- Add npm script "smoke".

Run npm test and npm run smoke -- --only S against the dev server and record results.
Follow CLAUDE.md. Only this task. When done: tsc, lint, update TASKS.md Notes, CHANGELOG.md, and report.
```

---

## Stage E — Authentication (P4)

### Prompt 16 — Remove organization from token, session and login (P4-01 → P4-06)

```
Do tasks P4-01 to P4-06 from docs/TASKS.md, following docs/PLAN.md phase P4 steps 1–6.

- src/lib/auth/jwt.ts: remove organizationId from AccessTokenPayload, createAccessToken and verifyAccessToken. userRole holds the role CODE.
- src/lib/auth/session.ts: remove the organization_id condition and parameter; select roles.code AS role_code and roles.name AS role_name; return { id, role: role_code, roleName, sessionId, roleId }.
- Login route + repository: delete getOrganizationByOrganizationID and its use; payload without organizationId; userRole = role code.
- /api/auth/me (+ me.repository.ts): remove organization_id; add company { name, logoUrl } read from core.company_profile; update Swagger.
- Check register and refresh for organization assumptions and fix them.
- Remove organization fields from src/types/auth.ts, src/layout/header/user-dropdown/type.ts, src/redux/slices/user/userTypes.ts, src/redux/slices/authSlices.ts, and fix every place tsc then reports.
- Any code that compared role NAMES (e.g. "SUPER ADMIN", "SUPER_ADMIN") must now compare codes — list each place you changed.

Do NOT touch /api/rbac/* logic yet beyond what tsc forces (note those spots for P5). Do NOT change the database.
Add unit tests for the new jwt payload. Implement smoke cases A-01 to A-04 in scripts/smoke.mjs and run them.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 17 — Permission-based authorization helper (P4-07)

```
Do task P4-07 from docs/TASKS.md.

Create src/lib/auth/authorize.ts (import "server-only"):
- getEffectivePermissions(roleId): permission codes of the role plus all ancestor roles through rbac.role_inheritance (recursive CTE, cycle-safe), only active permissions in active modules. Wrap with React cache() so it runs once per request.
- requireUser(): returns { user } or { response: 401 } (same shape style as requireActor in rbac/_lib.ts).
- hasPermission(user, code | code[]) — SUPER_ADMIN always true.
- requirePermission(code | code[], { all?: boolean }): 401 if not logged in, 403 if missing.
- Make requireActor() in src/app/api/rbac/_lib.ts and requireRole() in src/lib/auth/permissions.ts delegate to these helpers and compare role CODES. Keep their current external behaviour.

Unit tests: direct permission, inherited permission, inactive permission, inactive module, SUPER_ADMIN bypass, logged out. Smoke A-05.
Follow CLAUDE.md. Only this task. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 18 — Session cut-over script (P4-08)

```
Do task P4-08 from docs/TASKS.md.

Create db/migrations/<next number>_revoke_sessions_single_org.sql that sets revoked_at = NOW() on all active rows of auth.sessions (down section: none — explain in a comment). Apply it on dev with npm run db:migrate. Then confirm with smoke A-06 that an old cookie is treated as logged out and a fresh login works for every role. Also run the full smoke suite (S and A groups).

Add a "Deployment notes" section to CHANGELOG.md [Unreleased] saying all users must log in again after this release.
Follow CLAUDE.md. Only this task. When done: update TASKS.md and report.
```

---

## Stage F — RBAC API (P5)

### Prompt 19 — RBAC shared helper (P5-01)

```
Do task P5-01 from docs/TASKS.md in src/app/api/rbac/_lib.ts.

- Remove organization_id from RbacActor.
- audit(): stop inserting organization_id (the column still exists but is nullable until the contract migration).
- roleVisibleTo(): SUPER_ADMIN sees every role. ADMIN: first write the rule in docs/ARCHITECTURE.md based on docs/RBAS.md (suggested: all non-system roles, plus system roles read-only), then implement it.
- validatePermissionAssignment(): remove the dr/tr.organization_id filters; keep the delegator_role_id = actor.roleId rule and system-role protection.
- isSuperAdmin/isAdmin compare role codes.

Unit tests for roleVisibleTo and validatePermissionAssignment (mock the pool). tsc will now show errors in route files — list them, but fix them in the next prompts, not now, unless the fix is a one-word type change.
Follow CLAUDE.md. Only this task. When done: lint, test, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 20 — RBAC role routes (P5-02, P5-03)

```
Do tasks P5-02 and P5-03 from docs/TASKS.md. Files:
src/app/api/rbac/roles/route.ts, roles/[roleId]/route.ts, roles/[roleId]/users/route.ts, roles/[roleId]/delegations/route.ts, roles/permission-matrix/route.ts.

In each: remove organizationId query/body params, "Organization context is missing" branches, LEFT JOIN core.organizations and organization_name, and organization_id in INSERT/UPDATE column lists and WHERE clauses. Keep validation, transactions, audit calls and response shapes (minus organization fields). Update Swagger blocks.
If a file is minified into one-line statements, first make a separate commit that only reformats it (no logic change), then make the logic change.

Implement smoke R-01 to R-05 and run them as SUPER_ADMIN, ADMIN and GUARD.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 21 — Remaining RBAC routes (P5-04 → P5-07)

```
Do tasks P5-04, P5-05, P5-06 and P5-07 from docs/TASKS.md, using the same rules as the previous prompt. Files:
rbac/delegations/route.ts, delegations/[delegationId]/route.ts,
rbac/permission-grants/route.ts, permission-grants/[grantId]/route.ts, permission-grants/validate/route.ts,
rbac/role-inheritance/route.ts, role-inheritance/[inheritanceId]/route.ts, role-inheritance/validate/route.ts,
rbac/permissions/[permissionId]/roles/route.ts, permissions/[permissionId]/impact/route.ts.

Delegations: the unique check is now (delegator_role_id, target_role_id). Keep 409 on duplicates.
Reformat minified files in a separate commit first. Update Swagger.
Implement smoke R-06 to R-10 and run them for the three roles.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 22 — Permission checks and RBAC cleanup (P5-08 → P5-11)

```
Do tasks P5-08, P5-09, P5-10 and P5-11 from docs/TASKS.md.

- P5-08: in every route under src/app/api/rbac/**, replace requireActor() with requirePermission("<code>") using the permission codes in docs/ARCHITECTURE.md "Permission codes". Give me a table: route + method → permission code. If a needed code is missing from the seed, add it to db/seeds/0001_reference_data.sql.
- P5-09: diff each "route copy.ts" under rbac/role-permissions/** against its route.ts; if the copy has nothing extra, delete it; if it has something, tell me and do not delete.
- P5-10: check /api-docs output has no organizationId anywhere in RBAC.
- P5-11: grep -rn "organization" src/app/api/rbac must return nothing.

Smoke R-11 (GUARD gets 403 everywhere) and R-12 (audit rows without organization). Run the full smoke suite.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

---

## Stage G — Company API (P6)

### Prompt 23 — Company profile, settings, statistics (P6-01 → P6-03)

```
Do tasks P6-01, P6-02 and P6-03 from docs/TASKS.md, following docs/PLAN.md phase P6 steps 1–3.

- src/app/api/company/route.ts: GET (requireUser) and PATCH (requirePermission("company.update")) on core.company_profile. Reuse the validation from src/app/api/organizations/[organizationId]/route.ts and repository.ts; put DB access in src/app/api/company/company.repository.ts returning data or null.
- src/app/api/company/settings/route.ts: GET and PUT on core.app_settings, porting the logic of organizations/[organizationId]/settings/route.ts without organization params. Keep the same setting keys and validation.
- src/app/api/company/statistics/route.ts: port organizations/[organizationId]/statistics/route.ts using core.users instead of core.user_organizations.
- Audit every write. Swagger blocks with a "Company" tag.

Do NOT delete the old organizations routes yet (the UI still uses them).
Implement smoke C-01 to C-04 and run them.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 24 — Users repository, Swagger, emails, backlog (P6-04, P6-05, P6-06, P6-08)

```
Do tasks P6-04, P6-05, P6-06 and P6-08 from docs/TASKS.md.

- P6-04: src/app/api/admin/users/users.repository.ts and users.types.ts: remove joins to core.user_organizations / core.organizations and all organization_* fields. In admin/users/route.ts replace the role-name check with requirePermission("users.read") / ("users.create").
- P6-05: src/lib/swagger/swagger.config.ts: replace "Organizations Management" and "User Management - Organization" tags with "Company" and one "User Management" tag; update the API description text.
- P6-06: list every stub endpoint under src/app/api/organizations/[organizationId]/users/** with its purpose (from its Swagger comment), and add them as a backlog of /api/admin/users/... endpoints to docs/API-Architecture/user_management.md. Don't implement them.
- P6-08: delete src/lib/email/templates/organization/organization-created.template.ts (check it is not imported), move invitation.template.ts to templates/users/ and reword "organization" to company wording; update src/lib/email/README.md.

Smoke C-05. Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, update TASKS.md, CHANGELOG.md, and report.
```

---

## Stage H — Frontend (P7)

### Prompt 25 — System Settings page with company profile (P7-01, P7-02)

```
Do tasks P7-01 and P7-02 from docs/TASKS.md.

- src/constants/apiEndpoints.ts: add a COMPANY block (GET_PROFILE, UPDATE_PROFILE, GET_SETTINGS, UPDATE_SETTINGS, GET_STATISTICS) pointing to /api/company*. Leave the ORGANIZATION block for now.
- Build src/app/(dashboard)/(admin)/system-settings/page.tsx (currently a placeholder) with two tabs: "Company profile" and "Settings". Reuse UI components, form fields and hook patterns from organization-management/organization-settings/ and organization-forms/ (copy and adapt; don't import from the folder that will be deleted). Use relayService + API_ENDPOINTS like the existing hooks, show loading/error/success toasts (react-hot-toast), and add new UI text to src/messages/en.json.
- Hide edit controls if the user lacks company.update (use /api/auth/me or a permissions endpoint — tell me which you chose).

Manual check M-01, M-02: describe exactly what you verified and what I should click through.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, build, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 26 — Remove organization UI and state (P7-03, P7-04, P7-06)

```
Do tasks P7-03, P7-04 and P7-06 from docs/TASKS.md.

- P7-03: delete src/app/(dashboard)/(admin)/organization-management/**; remove the organizationManagement entry from src/layout/app-layout/sidebar/data.tsx and its key from src/messages/en.json; remove the ORGANIZATION block from src/constants/apiEndpoints.ts.
- P7-04: delete src/redux/slices/organization/* and its registration in src/redux/store.ts; remove any remaining organization state/actions/dispatches.
- P7-06: show the company name (and logo if set) from /api/auth/me in the header or sidebar header, falling back to APP_NAME.

Check M-03, M-04, M-07. Run npm run build.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, build, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 27 — RBAC UI without organizations (P7-05)

```
Do task P7-05 from docs/TASKS.md in src/app/(dashboard)/(admin)/role-permission-management/**.

- types/rbac.ts: remove scope: "global" | "organization" and every organizationId field.
- Update mock-data/index.ts, components/roles/role-form-dialog.tsx, role-details-workspace.tsx, components/access-management/delegation-form-dialog.tsx, permission-grant-form-dialog.tsx, delegations-panel.tsx, permission-grants-panel.tsx, and the pages roles, role-inheritance, modules, overview: remove organization fields, columns, filters, badges and labels.
- Do NOT connect the UI to the real API in this task (separate feature work) and don't redesign layouts.

Check M-05, M-06. Run npm run build.
Follow CLAUDE.md. Only this task. When done: tsc, lint, build, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 28 — Delete old organization API and final grep (P6-07, P7-07)

```
Do tasks P6-07 and P7-07 from docs/TASKS.md.

- Confirm nothing in src calls /api/organizations or /api/users/me/organizations (grep for the URLs and for API_ENDPOINTS.ORGANIZATION).
- Delete src/app/api/organizations/** and src/app/api/users/me/organizations/route.ts.
- Run grep -rni "organization" src --include=*.ts --include=*.tsx and show me every remaining match with a one-line reason why it should stay or a fix. Fix all that should go.
- Also grep for organization_id, user_organizations, core.organizations in src — must be empty.

Smoke C-06 and the full smoke suite; manual M-08 click-through instructions for me.
Follow CLAUDE.md. Only these tasks. When done: tsc, lint, test, smoke, build, update TASKS.md, CHANGELOG.md, and report.
```

> 🧑 Deploy this version to staging (and later production) and let it run. The database still has the old columns, so you can roll back the code if needed.

---

## Stage I — Remove old database structures (P8) — destructive

### Prompt 29 — Prepare contract migration (P8-01)

```
Do task P8-01 from docs/TASKS.md. Do not apply anything.

- Using the real constraint/index names in docs/DATABASE.md section 1 (re-check them on the dev DB with read-only queries on pg_constraint and pg_indexes), write db/migrations/<next number>_single_org_contract.sql based on docs/DATABASE.md section 5. Include: re-pointing rbac.user_data_scopes FK and unique, dropping old indexes, dropping organization_id from rbac.roles, rbac.user_roles, rbac.role_delegations, rbac.user_data_scopes, audit.audit_logs, the trigger decision recorded in ARCHITECTURE.md, and dropping core.user_organizations, core.organization_settings, core.organizations. Add a header comment: "DESTRUCTIVE – restore from backup to undo".
- Re-run db/checks/single_org_prechecks.sql and the code grep from Prompt 28. Paste results.
- Test the migration on a scratch DB restored from a fresh backup, then run the full smoke suite against an app pointed at that scratch DB.

Mark P8-01 as Blocked waiting for my sign-off.
Follow CLAUDE.md. When done: update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 30 — Apply contract migration to dev (P8-02 dev part) 🧑

> 🧑 Only after you have read the SQL from Prompt 29 and agree. Staging/production: run it yourself in a maintenance window after a backup.

```
I approve the contract migration from P8-01. Apply it to the DEV database only:
1. Fresh pg_dump -Fc backup into backups/ and a quick restore test into a scratch DB.
2. npm run db:migrate, then db:migrate:status.
3. Verify the organization tables and columns are gone (query information_schema).
4. Full test run: tsc, lint, npm test, npm run smoke, npm run build. Capture the regression responses into docs/testing/after-contract/ and diff with after-expand (only organization fields may differ).
Write a step-by-step production runbook (backup → migrate → verify → rollback by restore) into CHANGELOG.md "Deployment notes".
Follow CLAUDE.md. When done: update TASKS.md and report.
```

---

## Stage J — Cleanup and release (P9, P10)

### Prompt 31 — Cleanup and docs (P9-01 → P9-05)

```
Do tasks P9-01 to P9-05 from docs/TASKS.md.

- Move docs/tables.sql and src/lib/db/tables/RBAC_TABLES.sql to docs/archive/ with a header "Superseded by db/migrations". Delete src/lib/db/query/securegatecontrol_rbac_dummy_seed.sql (replaced by db/seeds); keep AUTH.sql only if it is still useful, otherwise archive it.
- Remove the SQL notes at the bottom of src/app/api/admin/users/route.ts and src/app/api/admin/users/SUPER_ADMIN.txt (move any useful endpoint list into docs/API-Architecture/user_management.md).
- Update docs: docs/Modules/009_Organization_Management.md → replace with a note pointing to 017_System_Settings.md and add a Company section there; remove multi-organization wording from docs/RBAS.md, docs/Role_and_Responsibility.md, docs/API-Architecture/*. Rewrite README.md: what the app is, requirements, .env setup, npm run db:migrate, db:seed, scripts/create-super-admin.mjs, npm run dev, tests.
- AGENTS.md: replace the absolute path with the relative one and add "Read CLAUDE.md first".
- Remove *.tsbuildinfo from git tracking.
- Update CLAUDE.md sections that described the migration as "in progress" so they describe the finished single-organization rules.

Follow CLAUDE.md. Only these tasks. When done: tsc, lint, build, update TASKS.md, CHANGELOG.md, and report.
```

### Prompt 32 — Final validation and security review (P10-01 → P10-03)

```
Do tasks P10-01, P10-02 and P10-03 from docs/TASKS.md.

- P10-01: run tsc, lint, npm test, npm run smoke (all groups), npm run build. Compare with the baseline error counts from P0-06.
- P10-02: write scripts/audit-api-auth.mjs that lists every src/app/api/**/route.ts and flags any exported handler that does not call requireUser/requirePermission/requireActor, except the allowed public routes (auth login/register/forgot/reset/verify/refresh, health, docs). Run it and fix or justify each finding. Also check: proxy covers all dashboard URLs (smoke S-01), no secrets in the tree (grep for password/secret/token values), cookie flags (httpOnly, secure in production, sameSite).
- P10-03: turn CHANGELOG.md [Unreleased] into a release section with a date, summary, breaking changes (re-login, removed /api/organizations, removed Organization Management page) and deployment notes.

Give me a final report: every TASKS.md item and its status, anything still Pending or Blocked, and remaining risks.
Follow CLAUDE.md. When done: update TASKS.md and report.
```

---

## Utility prompts (use any time)

### Fix prompt — when checks fail

```
The last task left these problems: [paste errors / failing smoke IDs / what you saw].
Find the root cause, explain it in 2–3 sentences, fix it with the smallest change that follows CLAUDE.md, and re-run the checks that failed plus tsc and lint. Do not start any new task. Update TASKS.md Notes and report.
```

### Review prompt — before committing a step

```
Review the uncommitted changes (git diff) against CLAUDE.md, the task's acceptance criteria in docs/TASKS.md, and docs/PLAN.md. Look for: leftover organization references, auth checks missing, non-parameterized SQL, repositories returning NextResponse, changes outside the task scope, missing audit calls, Swagger out of date. List findings by severity. Don't change code unless I say "fix them".
```

### Rollback prompt — when a step must be undone

```
Undo the last task [task IDs]. Use git to revert the code changes (git revert or git restore — show me the commands before running anything that discards work). If a database migration from this task was applied on dev, run its down section with npm run db:migrate -- --down <name>, or tell me if it has no down section and a restore from backups/ is needed. Update TASKS.md (set the tasks back to Pending with a note) and report.
```

### Resume prompt — when starting a new Claude Code session

```
Read CLAUDE.md and docs/TASKS.md. Tell me which tasks are Done, In progress, Blocked and Pending, what the last CHANGELOG entry says, and which prompt from docs/CLAUDE_CODE_PROMPTS.md should be sent next. Don't change anything.
```
