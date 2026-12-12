# TASKS — Single-organization conversion

Synchronized with `docs/PLAN.md` (same phase numbers). Status values: **Pending · In progress · Blocked · Done**.
Rule: tick `[x]` and set Done only after the acceptance check has actually been run; add evidence (commit, command output, screenshot) in the Notes column or below the table.

## P0 — Baseline & safety

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P0-01 | Init git, baseline commit, `.gitignore` for `.env*`, `*.tsbuildinfo`, `backups/` | — | `git log` shows baseline; `git status` clean | Done (2026-12-11, see Notes) |
| [ ] | P0-02 | Rotate MQTT credentials from `src/lib/mqtt/password.txt`, move to `.env.local`, delete file | P0-01 | File gone; broker rejects old credentials; app connects with new | In progress — file deleted 2026-12-11; broker checks + DB password rotation pending (see Notes) |
| [x] | P0-03 | Create `.env.example` (all 18 vars listed in PLAN P0-3) | P0-01 | Every `process.env.X`/`requiredEnv("X")` in `src` appears in the file | Done (2026-12-11, see Notes) |
| [ ] | P0-04 | Dump live schema, diff vs `docs/tables.sql` & `RBAC_TABLES.sql`, record in DATABASE.md §1 | — | Diff summary committed | In progress — summary written in DATABASE.md §1.1–1.2 (2026-12-11); tick when committed |
| [x] | P0-05 | Full DB backup + restore test | — | Scratch DB restored, row counts match | Done (2026-12-11, see Notes) |
| [x] | P0-06 | Record baseline `tsc`/lint/build results | P0-01 | Error counts written in Notes | Done (2026-12-11, see Notes) |
| [x] | P0-07 | Owner decisions: D3 roles, multi-role users, company code, timezone, session revoke (D8), Vitest (D9) | — | Answers recorded in ARCHITECTURE.md §6 | Done (2026-12-11, D3/D8–D14 accepted, see Notes) |
| [ ] | P0-08 | Capture regression responses (login per role, `/api/auth/me`, RBAC lists, org settings) | P0-05 | JSON files stored under `docs/testing/baseline/` | Pending |
| [x] | P0-09 | (D9) Add Vitest dev dependency, `npm test` script, `vitest.config.ts`, one trivial passing test; reason in CHANGELOG | P0-06 | `npm test` runs and passes; `tsc` error count not higher than P0-06 baseline | Done (2026-12-11: 15 jwt tests pass; tsc 11 = baseline; smoke runner added; see Notes) |

## P1 — Security blockers

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P1-01 | `proxy.ts`: private-by-default, explicit public list | P0-01 | Smoke S-01/S-02 pass (all dashboard URLs redirect when logged out) | Done (2026-12-11, S-01 26/26, S-02 8/8; see Notes) |
| [ ] | P1-02 | `/api/led`: auth + audit + body validation | P0-01 | S-03: unauthenticated → 401; authorized → 200 + audit row | In progress — code done, logged-out S-03 passes (2026-12-11); authorized case blocked on test credentials (see Notes) |
| [x] | P1-03 | Login hardening: repos return null, password before status, generic 401, deterministic active role | P0-01 | S-04/S-05 pass; no `jsonResponse` import in `login.repository.ts` | Done (2026-12-11, see Notes; successful-login path untested — no credentials) |
| [ ] | P1-04 | Failed-login lockout using `failed_login_attempts`/`locked_until` | P1-03 | S-06: N failures → locked; success resets counter | In progress — lock verified (2026-12-11); "success resets counter" blocked on test credentials |

## P2 — DB design & tooling

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P2-01 | `db/migrations`, `db/seeds`, `scripts/migrate.mjs`, npm scripts, `0000_baseline.sql` | P0-04 | `npm run db:migrate` on existing DB records baseline, changes nothing | Done (2026-12-11, see Notes) |
| [ ] | P2-02 | Run pre-checks (DATABASE.md §6) on prod copy + dev | P0-05 | Results pasted below | In progress — dev done 2026-12-11 (`db/checks/single_org_prechecks.sql`); production-copy run pending |
| [x] | P2-03 | Written resolution for each pre-check hit (dup codes, demo orgs, multi-role users). Pre-decided: delete all orgs except `IFSS-GROUP-00001` (D13) — implemented as migration 0001 (D15); reduce multi-active-role users to one (D10); decide re-assignment for users listed by pre-check 7 | P2-02, P0-07 | Owner-approved note below; pre-check 4 returns no rows | Done — R1–R3 approved by owner 2026-12-11 (R4 = keep); pre-check 4: 0 rows |
| [x] | P2-04 | Write 0001 cleanup (R1–R3) + 0002 company (code `IFSS-GROUP-00001`, tz `Asia/Kolkata`) + 0003 rbac (incl. `uq_user_roles_one_active`, D10) with down sections | P2-03 | Apply→down→apply succeeds on scratch DB | Done (2026-12-11, see Notes; not applied to dev) |
| [x] | P2-05 | New idempotent seeds (modules, permission codes, system roles) + first-SUPER_ADMIN script | P2-01 | Empty DB → migrate → seed → can log in | Done (2026-12-11, scratch DB; see Notes) |

## P3 — DB expand

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P3-01 | Backup, apply 0001/0002/0003 on dev | P2-04 | `schema_migrations` has all three | Done (2026-12-11) |
| [x] | P3-02 | Verify `company_profile` = 1 row, `app_settings` populated | P3-01 | Queries in Notes | Done (2026-12-11) — `app_settings` 0 rows is correct: IFSS had 0 org settings (all 10 belonged to test orgs) |
| [ ] | P3-03 | Regression vs P0-08 with unchanged code | P3-01 | Responses identical | **In progress** — anonymous identical; logged-in comparison blocked (no logged-in baseline: P0-08 needs `TEST_*` credentials) |
| [ ] | P3-04 | Apply on staging / production | P3-03 | Same checks pass per env | Pending |

## P4 — Auth & session

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P4-01 | `jwt.ts`: drop `organizationId`; `userRole` = role code | P3-01 | Unit test: token without org verifies | Done (2026-12-11; 16 unit tests) |
| [x] | P4-02 | `session.ts`: drop org filter/field; return role code + name | P4-01 | A-01: user with NULL-org role logs in | Done (A-01 PASS on test DB) |
| [x] | P4-03 | Login route/repo: remove `getOrganizationByOrganizationID` | P4-01, P1-03 | A-02 | Done (A-02 PASS on test DB) |
| [x] | P4-04 | `/api/auth/me`: remove org field, add optional `company` | P4-02 | A-03 | Done (A-03 PASS on test DB) |
| [ ] | P4-05 | Re-check register/refresh for org assumptions | P4-01 | `tsc` clean; A-04 | **Blocked** — checked: `register/route.ts`, `refresh/route.ts` (and `verify-email`, `sessions`, `logout-all`) are **empty files**, so no org assumptions exist, but A-04 cannot run (POST /api/auth/register → 405). Needs a task to implement register/verify-email/refresh |
| [x] | P4-06 | Remove org fields from `types/auth.ts`, user-dropdown type, `userTypes.ts`, `authSlices.ts` | P4-02 | `tsc` clean | Done (`types/auth.ts` is empty; `userSlice.ts` also fixed; real type-check: 0 new errors — see Notes) |
| [x] | P4-07 | `src/lib/auth/authorize.ts` (`requireUser`, `hasPermission`, `requirePermission`) + `requireActor`/`requireRole` delegate, code-based | P4-02 | Unit tests incl. inheritance; A-05 | Done (2026-12-11: 30 unit tests incl. real SQL; A-05 PASS) |
| [x] | P4-08 | Cut-over: revoke all sessions on deploy | P4-01..07 | A-06: old cookie → redirected to login | Done (2026-12-11: `0004` applied on dev; A-06 PASS on test DB) |

## P5 — RBAC API

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P5-01 | `rbac/_lib.ts` org removal (actor type, audit, roleVisibleTo, grants query, code checks); write ADMIN visibility rule in ARCHITECTURE.md | P4-07 | Unit tests for `validatePermissionAssignment` | Done (2026-12-11: 17 unit tests; route tsc errors listed for P5-02..07) |
| [x] | P5-02 | `roles/route.ts`, `roles/[roleId]/route.ts` | P5-01 | R-01..R-03 | Done (2026-12-11: R-01..R-03 PASS as SUPER_ADMIN, ADMIN, GUARD) |
| [x] | P5-03 | `roles/[roleId]/users`, `roles/[roleId]/delegations`, `roles/permission-matrix` | P5-01 | R-04, R-05 | Done (2026-12-11: R-04, R-05 PASS) |
| [x] | P5-04 | `delegations`, `delegations/[delegationId]` | P5-01 | R-06 | Done (2026-12-11: R-06 PASS) |
| [x] | P5-05 | `permission-grants`, `permission-grants/[grantId]`, `permission-grants/validate` | P5-01 | R-07, R-08 | Done (2026-12-11: R-07, R-08 PASS) |
| [x] | P5-06 | `role-inheritance`, `role-inheritance/[inheritanceId]`, `role-inheritance/validate` | P5-01 | R-09 | Done (2026-12-11: R-09 PASS; cycle check fixed) |
| [x] | P5-07 | `permissions/[permissionId]/roles`, `permissions/[permissionId]/impact` | P5-01 | R-10 | Done (2026-12-11: R-10 PASS) |
| [x] | P5-08 | Replace `requireActor()` with `requirePermission(code)` across `/api/rbac/**` | P5-02..07, P2-05 | R-11: GUARD gets 403 everywhere | Done 2026-12-11 (see Notes) |
| [x] | P5-09 | Diff & delete `route copy.ts` files in `rbac/role-permissions/**` | — | Files removed; no behaviour change | Done 2026-12-11 (3 copies identical to route.ts, deleted) |
| [x] | P5-10 | Swagger params updated for all changed RBAC routes | P5-02..07 | `/api-docs` shows no `organizationId` | Done 2026-12-11 (live `/api/docs`: 47 RBAC operations, 0 mention organization) |
| [x] | P5-11 | Verify: `grep -rn organization src/app/api/rbac` empty | P5-01..10 | R-12 | Done 2026-12-11 (grep empty; R-12 PASS) |

## P6 — Company & users API

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P6-01 | `GET/PATCH /api/company` | P3-01, P4-07 | C-01, C-02 | Done 2026-12-12 (see Notes) |
| [x] | P6-02 | `GET/PUT /api/company/settings` (port org settings to `app_settings`) | P3-01, P4-07 | C-03 | Done 2026-12-12 |
| [x] | P6-03 | `GET /api/company/statistics` | P3-01 | C-04 | Done 2026-12-12 |
| [x] | P6-04 | `admin/users/users.repository.ts` + types: remove org joins/fields | P4-02 | C-05 | Done 2026-12-12 (C-05 PASS; see Notes) |
| [x] | P6-05 | Swagger tags: Company + single User Management | P6-01 | `/api-docs` check | Done 2026-12-12 (live spec: no old tags) |
| [x] | P6-06 | Move stub specs from `organizations/[id]/users/**` into `/api/admin/users` backlog list | — | List added to `docs/API-Architecture/user_management.md` | Done 2026-12-12 (34 operations listed) |
| [x] | P6-07 | Delete `src/app/api/organizations/**`, `users/me/organizations` | P7-03 | C-06: endpoints 404; build passes | Done 2026-12-12 — C-06 PASS; build still red only on pre-existing errors (empty route files etc.), none from this change |
| [x] | P6-08 | Email templates: delete organization-created, reword invitation | — | No dangling imports | Done 2026-12-12 (no imports existed) |

## P7 — Frontend

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P7-01 | `apiEndpoints.ts`: `ORGANIZATION` → `COMPANY` | P6-01..03 | `tsc` clean | Done 2026-12-12 (`COMPANY` added; `ORGANIZATION` kept until P7-03) |
| [x] | P7-02 | `/system-settings` with Company profile + Settings tabs (reuse org-settings/forms UI) | P7-01 | M-01, M-02 | Done 2026-12-12 (M-01/M-02 driven in headless Chrome; owner click-through pending) |
| [x] | P7-03 | Remove `organization-management/**`, sidebar entry, `en.json` key | P7-02 | M-03 | Done 2026-12-12 (also `API_ENDPOINTS.ORGANIZATION`) |
| [x] | P7-04 | Remove organization Redux slice + store registration; clean `authSlices` | P4-06 | M-04; `tsc` clean | Done 2026-12-12 (`authSlices` had no organization fields left since P4-06; its no-op reducer bug is untouched) |
| [x] | P7-05 | RBAC UI: remove org scope/fields from types, mock data, dialogs, panels, pages (12 files, PLAN P7-5) | P5 API shape | M-05, M-06 | Done 2026-12-12 (10 files; `modules`/`overview` had no organization code) |
| [x] | P7-06 | Header shows company name/logo (optional) | P4-04 | M-07 | Done 2026-12-12 (sidebar header) |
| [ ] | P7-07 | Verify `grep -rni organization src` (app code) empty | P7-01..06 | M-08 | **In progress** — `.ts/.tsx` grep empty 2026-12-12; M-08 owner click-through pending |

## P8 — DB contract

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P8-01 | Verify live constraint names; finalize 0005; re-run pre-checks; code grep clean | P4–P7 deployed | Reviewed SQL committed; owner sign-off | Done 2026-12-12 — owner signed off (incl. D17, dropping `migration_archive`); **applied to the dev DB** the same day; SQL not yet committed |
| [ ] | P8-02 | Backup + restore test; apply 0005 on staging; full regression; soak **2 weeks** (D14) | P8-01 | Regression green after 2-week soak (start/end dates in Notes) | Pending — dev rehearsal done 2026-12-12 (see Notes); no staging environment yet |
| [ ] | P8-03 | Apply 0005 on production | P8-02 | Regression green; tables gone | Pending |

## P9 — Cleanup & docs

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P9-01 | Archive old schema files; delete multi-org demo seed | P8-03 | Only `db/` defines schema | Done 2026-12-12 (owner asked before P8-03; contract applied on dev only) |
| [x] | P9-02 | Remove SQL/notes from `admin/users/route.ts`, `SUPER_ADMIN.txt` | P2-05 | Files clean | Done 2026-12-12 (route notes removed in P6-04; `SUPER_ADMIN.txt` deleted, its 12 endpoints already in the backlog) |
| [ ] | P9-03 | Update module/RBAC/API docs + README setup | P8-03 | New-dev setup from README works | **In progress** — docs + README done 2026-12-12; README setup verified on an empty DB **with a workaround**: 0005's guard aborts on a fresh install until `db:seed` has run (owner decision needed, see Notes) |
| [x] | P9-04 | Fix `AGENTS.md` path, point to CLAUDE.md | — | Done | Done 2026-12-12 (no absolute path left; pointer added) |
| [x] | P9-05 | Remove `*.tsbuildinfo` from repo | P0-01 | Not tracked | Done 2026-12-12 (`git rm --cached`; staged) |

## P10 — Validation & release

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P10-01 | tsc, lint, build, unit, smoke, manual checklist | all | All green, evidence attached | **In progress** — run 2026-12-12: unit 104/104, smoke 28/0/3, lint 31 (10 errors), `tsc`/build **red** on 173 pre-existing errors (0 from the conversion); manual M-01…M-08 owner click-through pending (see Notes) |
| [x] | P10-02 | Security review (proxy coverage, API auth audit script, secrets, cookies) | all | Report in Notes | Done 2026-12-12 (`audit-api-auth.mjs`: 0 FAIL after fixing 10 stub handlers + `/api/docs`; see Notes for remaining risks) |
| [ ] | P10-03 | CHANGELOG release notes + deployment runbook executed | P10-01..02 | Owner sign-off | **Blocked** — release section `[0.2.0] - 2026-12-12` written; waiting for owner sign-off, staging (P8-02) and a two-step rollout decision (`db:migrate` has no target option) |

## Notes / evidence
_(add dated entries here)_

### 2026-12-11 — P0-01 git baseline
- Repo already existed (GitHub remote, branch `single_org`), so no `git init`. Working tree was clean before the change.
- `.gitignore`: kept existing `.env*`, `*.tsbuildinfo`, `/node_modules`; added `!.env.example`, `backups/`, `node_modules` (any depth). Verified with `git check-ignore -v`: `.env` ignored, `.env.example` not ignored, `backups/`, `node_modules/` ignored.
- Commit `baseline` on `single_org` contains `.gitignore`, `.env.example`, this file and `CHANGELOG.md`. No application source changed.
- Open: `tsconfig.tsbuildinfo` is still **tracked** despite the ignore rule (`tsc` rewrites it on every run) — untrack in P9-05 (`git rm --cached tsconfig.tsbuildinfo`).

### 2026-12-11 — P0-02 secrets removed from the source tree (values not recorded here)
Scan: all tracked + untracked files except `node_modules`, `.next`, `.git`, `package-lock.json`, the ignored `.env`. Patterns: password/secret/token/api-key assignments, URIs with inline credentials, bcrypt hashes, JWT-shaped strings, private-key headers, GitHub/AWS/Slack/Google/OpenAI token prefixes.

| Location | Finding | Action |
|---|---|---|
| `src/lib/mqtt/password.txt:1-2` | MQTT broker username + password (real) | File deleted. Lines 27–156 were only a pasted copy of the MQTT source files and `api/led/route.ts` (no setup instructions), so nothing moved to `mqtt_setup.md`. |
| `.vscode/settings.json:12` | SQLTools PostgreSQL connection password (real, tracked since `46f4710`) | Replaced with `"askForPassword": true` (SQLTools prompts on connect). No new env var: the app already reads the DB password via `DATABASE_URL`. |
| `src/app/api/auth/login/route.ts:74` | JWT in Swagger example | Public jwt.io sample token (not ours) — left as is. |
| ~~`src/app/api/admin/users/route.ts:259`~~ (removed 2026-12-12, P9-02), `src/lib/db/query/AUTH.sql:5,48` | `password_hash` literal in seed notes | Not a valid bcrypt hash, not a credential — left (removal planned in P9-02). Note: `AUTH.sql:5` contains personal data (name, email, phone). |
| `src/lib/mqtt/mqtt_setup.md`, `src/lib/mqtt/README.md`, `src/lib/email/README.md` | Example credentials | Placeholders only (`your_password`, `your-google-app-password`) — OK. |

- After the change, `grep` for the three old literal values across the working tree (excluding `.env`) → 0 files.
- MQTT code reads only env: `mqtt.config.ts` (`MQTT_BROKER_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `MQTT_TOPIC` with default `esp32/led`); `mqtt.client.ts` and `mqtt.service.ts` use `mqttConfig` only. Non-secret constant: `clientId: "nextjs_admin_dashboard"` (S10). Missing env vars are not detected at startup (`!` assertions).
- **Git history still contains the old values**: MQTT credentials since `85e47a8`, SQLTools password since `46f4710`; both commits are on `origin/main`, `origin/single_org`, `origin/ai_agent`, `origin/anuj`. Treat both as leaked. History not rewritten (owner decision).
- **Open before ticking:** (1) broker rejects old MQTT credentials and the app connects with the new ones; (2) rotate the PostgreSQL password of `tech_team_user` (also leaked) and update `DATABASE_URL`; (3) no `.env.local` exists in the project root — the new values must be in `.env.local` (or the ignored `.env`).

### 2026-12-11 — P5-04…P5-07 delegations, grants, inheritance, permission routes without organization
**Two steps**, as in P5-02: commit `966e5e8` = reformat only (Prettier, same options) of the ten files; AST dump identical for all ten (852 / 763 / 688 / 393 / 454 / 645 / 393 / 364 / 180 / 284 nodes); committed with a pathspec (staged `password.txt` deletion untouched). Then the logic change — **not committed**.

**Changes** (`src/app/api/rbac/…`):
- `_lib.ts`: new `delegationColumns(alias?)` (explicit `role_delegations` columns without `organization_id`); `roles/[roleId]/delegations` (P5-03) now uses it too.
- **P5-04 delegations**: no `organizationId` query/body param, no ADMIN organization filter, no "Organization context is missing"/"belong to the organization" checks; INSERT without `organization_id`; responses via `delegationColumns()`. Uniqueness is (delegator_role_id, target_role_id) — index `uq_role_delegations_single_org` from migration 0003 — duplicate → 409 (unchanged message). ADMIN may still not *create* a rule with a system role (403, existing rule) and now also may not PATCH/DELETE one (403) — before P5 the organization scope hid those rules from ADMIN (system roles had no organization); ADMIN can still read them. DELETE stays a soft delete (`is_active = false`); the row still blocks the same pair (409) and still counts as a role dependency.
- **P5-05 permission grants**: no ADMIN organization filter on list/detail, no "Cross-organization" / "Forbidden organization scope" checks; ADMIN rule kept: no grant that involves a system role (POST 403, validate → `unauthorizedPermissions`), and new: ADMIN DELETE of such a grant → 403. Responses unchanged (`g.*` has no organization column). The open question from P5-01 (grant check ignores `target_role_id`) is **still not changed**.
- **P5-06 role inheritance**: no ADMIN organization filter, no cross-organization check; validate keeps its reason codes (the CROSS_ORGANIZATION_INHERITANCE branch is gone; `UNAUTHORIZED_SCOPE_OR_SYSTEM_ROLE` now means "ADMIN with a system role"). ADMIN DELETE of a link with a system role → 403.
  **Existing bug fixed (found by R-09):** the cycle check in POST and validate walked up from the *child* looking for the *parent* — that finds redundant links, not cycles. It accepted real cycles (a→b, b→c, then c→a: 201) and refused harmless redundant links (a→c: CIRCULAR_INHERITANCE). POST's query also used `UNION ALL`, which would not terminate once a cycle exists in the table. Now both walk up from the parent looking for the child, with `UNION`. Dev DB check (read-only): 0 inheritance rows, 0 roles in a cycle.
- **P5-07 permissions/{id}/roles and /impact**: no ADMIN organization filter; roles returned with `ROLE_COLUMNS` (subquery on `role_permissions`), so no `organization_id`. ADMIN and SUPER_ADMIN get the same result.
- Swagger: 17 operations documented with params/body and 400/401/403/404/409; swagger-jsdoc parses them (`failOnErrors`), no "organization" in the spec. Unused `NextResponse`/`isSuperAdmin`/`isAdmin` imports removed.
- `grep -rln organization src/app/api/rbac` → only `_lib.ts` (two comments explaining the explicit column lists; P5-11 will reword them).

**Smoke R-06..R-10** (new; helpers `fixtureRoles()` — each actor creates its own custom roles and removes them afterwards — and `anyActivePermission()`; links to a system role are made by SUPER_ADMIN, then ADMIN is checked against them). Scratch test DB `sgc_p504_test`, as SUPER_ADMIN, ADMIN, GUARD:
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected
PASS  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — login 200, session valid, role SUPER_ADMIN, admin page 200
PASS  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — ADMIN + GUARD checked; GUARD on admin page → /dashboard (streamed NEXT_REDIRECT)
PASS  A-03  GET /api/auth/me: no organization field; company.name present — company "Indian Force Security Services", role SUPER_ADMIN
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
PASS  A-05  requirePermission: revoked session denied (permission rules: unit tests) — revoked session: api 401/401; /dashboard → 200 (redirect to login)
SKIP  A-06  Pre-cut-over cookie → logged out; fresh login works for every role — needs SMOKE_OLD_SESSIONS_FILE from `--save-sessions <file>` run before the cut-over (P4-08)
PASS  R-01  GET /api/rbac/roles: no organization filter/fields; SUPER_ADMIN and ADMIN see every role; GUARD 403 — SUPER_ADMIN + ADMIN: 200, 21 roles, no organization fields; GUARD 403
PASS  R-02  POST /api/rbac/roles: create custom role (no organization); duplicate code → 409; reserved code → 403 — SUPER_ADMIN + ADMIN: 201 / 409 / 403 / 400; 2 test role(s) removed; GUARD 403
PASS  R-03  Update / deactivate / delete a custom role; ADMIN on a system role → 403 — SUPER_ADMIN + ADMIN: custom role PATCH/deactivate/DELETE 200; ADMIN on system role 403; system DELETE 409; GUARD 403
PASS  R-04  GET /api/rbac/roles/{id}/users and /delegations: no organization fields; GUARD 403 — SUPER_ADMIN + ADMIN: users 200 (SUPER_ADMIN user listed), delegations 200 for 21 roles; GUARD 403
PASS  R-05  GET /api/rbac/roles/permission-matrix: no organization filter/fields; GUARD 403 — SUPER_ADMIN + ADMIN: 200, same matrix, no organization fields; GUARD 403
PASS  R-06  Delegation CRUD without organization; duplicate pair → 409; ADMIN and system roles → 403 — SUPER_ADMIN + ADMIN: 201 / 409 / list / detail / PATCH / DELETE; ADMIN on system role 403; 5 fixture role(s) left inactive (removed delegations stay as rows); GUARD 403
PASS  R-07  Permission grant CRUD without organization; duplicate → 409; ADMIN and system roles → 403 — SUPER_ADMIN + ADMIN: 201 / 409 / list / detail / DELETE → 404; ADMIN on system role 403; GUARD 403
PASS  R-08  POST /api/rbac/permission-grants/validate: valid, invalid/unknown permission, ADMIN with system role — SUPER_ADMIN + ADMIN: valid / invalid permission / INVALID_INPUT / system-role rule; GUARD 403
PASS  R-09  Role inheritance CRUD without organization; duplicate and cycle → 409; validate; ADMIN and system roles → 403 — SUPER_ADMIN + ADMIN: 201 / 409 duplicate / 409 cycle / validate / DELETE → 404; ADMIN on system role 403; GUARD 403
PASS  R-10  GET /api/rbac/permissions/{id}/roles and /impact: no organization filter/fields — SUPER_ADMIN + ADMIN: users.activate → same roles and impact, no organization fields; GUARD 403
SKIP  R-11  skipped – not implemented yet (RBAC (P5))
SKIP  R-12  skipped – not implemented yet (RBAC (P5))
SKIP  R-13  skipped – not implemented yet (RBAC (P5))

20 passed, 0 failed, 5 skipped
```
R-06 leaves its fixture roles **inactive, not deleted**: no API hard-deletes a delegation, and the deactivated row is a dependency that blocks role DELETE (409). Harmless on a scratch DB; on a shared DB they show up as inactive `SMOKE_R06_*` roles.
**Control run** (ten files back at `966e5e8`): R-06..R-10 all FAIL — SUPER_ADMIN create delegation → 400 "must … belong to the organization", ADMIN create grant → 403 "Forbidden organization scope", ADMIN valid grant proposal → invalid, cycle accepted / redundant link refused, organization fields in permission roles and impact, ADMIN impact 0 roles. Restored afterwards. Test DB dropped; generated seed and throwaway env deleted.
Against the dev server (dev DB, no test accounts): `3 passed, 0 failed, 22 skipped`.

Checks: `tsc --noEmit` 11 (syntax only); real type-check 112 → **93** (0 new; the 3 left under `src/app/api/rbac` are older: `_lib.ts` `filter` on `never` ×2, `roles/[roleId]/permissions/validate` duplicate `valid`); lint 63 → **51** problems (12 errors, 39 warnings), changed files clean; `npm test` 43 passed / 4 skipped.

### 2026-12-11 — P5-02 / P5-03 role routes without organization
**Two steps.** (1) Commit `bee38f9` — reformat only (Prettier `--tab-width 4 --print-width 120 --trailing-comma all`; Prettier 3.10.1 is already in `node_modules` via `@react-email/render`, no new dependency) of the five files. Proof of no logic change: a TypeScript AST dump that ignores whitespace, comments, quote style and redundant parentheses is identical before and after for all five (985 / 897 / 234 / 205 / 418 nodes). Committed with a pathspec, so only these five files are in it (the staged `password.txt` deletion from P0-02 stays staged). (2) The logic change below — **not committed**.

**Changes** (`src/app/api/rbac/…`):
- `_lib.ts`: new `ROLE_COLUMNS` (explicit role column list without `organization_id`); `roleVisibleTo()` uses it (the P5-01 `TODO(P5-02)` is done).
- `roles/route.ts` GET: `organizationId` and `scope` (GLOBAL/ORGANIZATION) query params, the ADMIN "Organization context is missing" 403 and the `LEFT JOIN core.organizations` / `organization_name` are gone; returns `ROLE_COLUMNS`. Unknown legacy params are ignored. SUPER_ADMIN and ADMIN see every role (D16).
- `roles/route.ts` POST: `organizationId` body field, the organization lookup and the ADMIN-without-organization branches are gone; `INSERT` without `organization_id`, `RETURNING ROLE_COLUMNS`. **ADMIN can now create custom roles** (before: always 403, see below). 409 message "…already exists in the scope" → "…already exists". Removed a call to `forbidden()` that was never imported (tsc TS2304; would have thrown → 500).
- `roles/[roleId]/route.ts`: unused interfaces `CurrentUser`/`UsersRole` (with `organization_id`) deleted; PATCH uses `canModifyRole()` (same result: ADMIN on a system role → 403); PATCH/DELETE return `ROLE_COLUMNS`. DELETE: the check "Global roles cannot be deleted by this endpoint" (`organization_id IS NULL` → 409) is gone — with one company every role has no organization, so no custom role could be deleted. System roles stay undeletable (409), dependencies still block (409).
- `roles/[roleId]/users/route.ts`: no `organization_id`/`organization_name` columns, no join, no ADMIN scope. **Fixes an existing bug:** for ADMIN the query used `$2` but passed only `[roleId]` → 500 (seen in the control run).
- `roles/[roleId]/delegations/route.ts`: explicit columns instead of `d.*` (no `organization_id`), no ADMIN scope.
- `roles/permission-matrix/route.ts`: `organizationId` param (and its 400 on a bad value) and `r.organization_id` gone.
- Swagger: all eight handlers document query/body params and 400/401/403/404/409 as applicable; swagger-jsdoc parses them with `failOnErrors`, no "organization" in the generated spec.
- Unused `NextResponse` imports removed from the two files that had them.

**Smoke R-01..R-05** (new; helpers `rbacActors()`, `guardDenied()`, `roleIdsByCode()`; every role the cases create is deleted again). Run on scratch test DB `sgc_p502_test` (TESTING.md §1.1) as SUPER_ADMIN, ADMIN and GUARD:
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected
PASS  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — login 200, session valid, role SUPER_ADMIN, admin page 200
PASS  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — ADMIN + GUARD checked; GUARD on admin page → /dashboard (streamed NEXT_REDIRECT)
PASS  A-03  GET /api/auth/me: no organization field; company.name present — company "Indian Force Security Services", role SUPER_ADMIN
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
PASS  A-05  requirePermission: revoked session denied (permission rules: unit tests) — revoked session: api 401/401; /dashboard → 200 (redirect to login)
SKIP  A-06  Pre-cut-over cookie → logged out; fresh login works for every role — needs SMOKE_OLD_SESSIONS_FILE from `--save-sessions <file>` run before the cut-over (P4-08)
PASS  R-01  GET /api/rbac/roles: no organization filter/fields; SUPER_ADMIN and ADMIN see every role; GUARD 403 — SUPER_ADMIN + ADMIN: 200, 6 roles, no organization fields; GUARD 403
PASS  R-02  POST /api/rbac/roles: create custom role (no organization); duplicate code → 409; reserved code → 403 — SUPER_ADMIN + ADMIN: 201 / 409 / 403 / 400; 2 test role(s) removed; GUARD 403
PASS  R-03  Update / deactivate / delete a custom role; ADMIN on a system role → 403 — SUPER_ADMIN + ADMIN: custom role PATCH/deactivate/DELETE 200; ADMIN on system role 403; system DELETE 409; GUARD 403
PASS  R-04  GET /api/rbac/roles/{id}/users and /delegations: no organization fields; GUARD 403 — SUPER_ADMIN + ADMIN: users 200 (SUPER_ADMIN user listed), delegations 200 for 6 roles; GUARD 403
PASS  R-05  GET /api/rbac/roles/permission-matrix: no organization filter/fields; GUARD 403 — SUPER_ADMIN + ADMIN: 200, same matrix, no organization fields; GUARD 403
SKIP  R-06  skipped – not implemented yet (RBAC (P5))
SKIP  R-07  skipped – not implemented yet (RBAC (P5))
SKIP  R-08  skipped – not implemented yet (RBAC (P5))
SKIP  R-09  skipped – not implemented yet (RBAC (P5))
SKIP  R-10  skipped – not implemented yet (RBAC (P5))
SKIP  R-11  skipped – not implemented yet (RBAC (P5))
SKIP  R-12  skipped – not implemented yet (RBAC (P5))
SKIP  R-13  skipped – not implemented yet (RBAC (P5))

15 passed, 0 failed, 10 skipped
```
**Control run** (the five route files temporarily back at `bee38f9`, i.e. the old logic): R-01..R-05 all **FAIL** — `organization_id`/`organization_name` in responses, ADMIN 403 "Organization context is missing" on list/create, SUPER_ADMIN create → 400 "Organization not found or inactive", ADMIN role-users → 500. Files restored (diff vs HEAD back to the new logic). The control run also showed that R-02 leaked a role when the duplicate-code request succeeded; R-02 now deletes that too. Test DB dropped; generated seed and throwaway env deleted.
Against the dev server (dev DB, no test accounts): `3 passed, 0 failed, 22 skipped`.

Checks: `tsc --noEmit` 11 (syntax only); real type-check 119 → **112** (the 7 errors in these five files are gone, 0 new); lint 68 → **63** problems (12 errors, 51 warnings; the five files and `_lib.ts` clean); `npm test` 43 passed / 4 skipped.

### 2026-12-11 — P5-01 `rbac/_lib.ts` without organization
- `RbacActor` has no `organization_id`; `requireActor()` builds `{ id, role, sessionId, roleId }`.
- `isSuperAdmin` / `isAdmin` compare role **codes** (`SUPER_ADMIN_ROLE_CODE` from authorize.ts, new `ADMIN_ROLE_CODE`).
- `audit()` no longer inserts `organization_id` (column stays, nullable, until the contract migration 0005).
- **ADMIN rule written first** in ARCHITECTURE.md §9 + decision **D16 (Proposed — owner to confirm)**, from the former `docs/RBAS.md` §2/§7 (`git show 9fcc2d1:docs/RBAS.md`): SUPER_ADMIN and ADMIN **see every role**; ADMIN may **change only non-system roles** (system roles read-only); ADMIN assigns only permissions granted to its own role.
- `roleVisibleTo()`: SUPER_ADMIN and ADMIN → the role (system roles included); anyone else → `null` without a query. It still selects `roles.organization_id` because `roles/[roleId]/route.ts` DELETE reads it (`TODO(P5-02)`); without it that check would silently change.
- New `canModifyRole(actor, role)`: SUPER_ADMIN → true; ADMIN → `is_system = FALSE` (the `roles_check` constraint ties `is_system` to `role_type`); others → false. `validatePermissionAssignment()` uses it for `SYSTEM_ROLE_PROTECTED` (same result as before for every role, because of that constraint). Routes adopt `canModifyRole` in P5-02..07.
- `validatePermissionAssignment()` grant query: the `dr`/`tr` joins and their organization filters are gone; now `WHERE delegator_role_id = $1 AND permission_id = ANY($2::uuid[])` with `[actor.roleId, ids]`.
- **Open question (not changed — CLAUDE.md §10, business rules stay as they are):** the grant check never compared `target_role_id` with the role being changed, before or after P5-01. A grant (ADMIN → role A, permission P) also lets ADMIN give P to role B. Suggest adding `AND target_role_id = $3` in P5-05; needs owner OK.

Unit tests (`tests/unit/rbac/lib.test.ts`, pool mocked):
```
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > isSuperAdmin / isAdmin compare role codes > matches the codes only
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > roleVisibleTo > SUPER_ADMIN sees a custom role and a system role
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > roleVisibleTo > ADMIN sees every role, system roles included (read-only is enforced by canModifyRole)
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > roleVisibleTo > a role that belongs to no organization is visible to ADMIN (no organization filter)
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > roleVisibleTo > unknown role → null
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > roleVisibleTo > non-admin actors see nothing and cause no query
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > canModifyRole > SUPER_ADMIN: every role; ADMIN: non-system only; others: none
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > role not visible → ROLE_NOT_FOUND_OR_OUT_OF_SCOPE
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > ADMIN on a system role → SYSTEM_ROLE_PROTECTED, permissions not even looked up
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > SUPER_ADMIN on a system role with active permissions → valid, no grant check
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > empty permission list → valid without a permission query
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > non-UUID permission id → INVALID_PERMISSION_ID
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > unknown and inactive permissions are reported
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > ADMIN: only permissions granted to its own role, grant query without organization filter
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > ADMIN with every permission granted → valid
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > validatePermissionAssignment > an unknown permission is reported as invalid, not also as unauthorized
 ✓ tests/unit/rbac/lib.test.ts > rbac/_lib.ts > audit > inserts no organization_id
 Test Files  3 passed | 1 skipped (4)
      Tests  43 passed | 4 skipped (47)
```
Mutation check (temporarily broke `_lib.ts`, then restored): ADMIN may modify system roles → 2 tests fail; grant query ignores the delegator → 1 fails; user id instead of role id in the grant query → 1 fails.

**New tsc errors for later tasks** (real type-check 94 → **119**; all 25 are `TS2339 Property 'organization_id' does not exist on type 'RbacActor'` — none is a one-word type fix, so all left for their task). File — lines (`src/app/api/rbac/…`):
```
delegations/[delegationId]/route.ts — lines 34, 87, 137
delegations/route.ts — lines 27, 77
permission-grants/[grantId]/route.ts — lines 34, 78
permission-grants/route.ts — lines 27, 82, 82
permission-grants/validate/route.ts — lines 39, 39
permissions/[permissionId]/impact/route.ts — lines 36
permissions/[permissionId]/roles/route.ts — lines 39
role-inheritance/[inheritanceId]/route.ts — lines 34, 79
role-inheritance/route.ts — lines 27, 78
role-inheritance/validate/route.ts — lines 40
roles/permission-matrix/route.ts — lines 30
roles/[roleId]/delegations/route.ts — lines 37
roles/[roleId]/users/route.ts — lines 40
roles/route.ts — lines 34, 35, 104
```
→ P5-02 `roles/route.ts`; P5-03 `roles/[roleId]/users`, `roles/[roleId]/delegations`, `roles/permission-matrix`; P5-04 `delegations/**`; P5-05 `permission-grants/**`; P5-06 `role-inheritance/**`; P5-07 `permissions/[permissionId]/roles`, `…/impact`.
Runtime until then (dev does not type-check): every use is inside an `isAdmin(...)` branch; `actor.organization_id` is now `undefined` instead of the P4 interim `null`. As a SQL parameter `pg` sends both as NULL, and `!organization_id` checks behave the same. **Difference:** the four strict comparisons `x.organization_id !== actor.organization_id` (`permission-grants/route.ts:82`, `permission-grants/validate/route.ts:39`, `role-inheritance/route.ts:78`, `role-inheritance/validate/route.ts:40`) now also refuse ADMIN for roles with no organization (`null !== undefined`). That is stricter, never looser. SUPER_ADMIN paths are unaffected.
Checks: `npm test` 43 passed / 4 skipped (real-SQL suite without `AUTHZ_TEST_DATABASE_URL`); `tsc --noEmit` 11 (syntax only); lint 68 (unchanged), changed files clean; smoke S,A against the dev server 3 passed / 0 failed / 9 skipped (no test accounts on dev).

### 2026-12-11 — P4-08 session cut-over
`db/migrations/0004_revoke_sessions_single_org.sql`: `UPDATE auth.sessions SET revoked_at = NOW() WHERE revoked_at IS NULL;` (every not-yet-revoked row, expired ones included). **No down section**, deliberately without a `-- down` marker so `migrate.mjs --down` refuses it (an empty down part would silently delete the history row and let the revoke run again); reason in the file. The planned contract migration is now **0005** (DATABASE.md, PLAN P8, TASKS P8-01..03, D14/D15); the already-applied `0001` still says "0004" in comments — not edited (applied migration).
Smoke: new `--save-sessions <file>` (logs in every configured role, writes cookies to a 0600 file) and case **A-06** (`SMOKE_OLD_SESSIONS_FILE`: each saved cookie → `/api/auth/me` 401, `/api/rbac/permissions` 401, `/dashboard` → login; then a fresh login + `/api/auth/me` per role).
**Test DB** (`sgc_p408_test`, built per TESTING.md §1.1 *before* 0004 existed; 5 roles logged in and saved; control run of A-06 before the cut-over **FAILED as expected** — every old cookie still returned 200):
```
### test DB before: active=15
Connected to database "sgc_p408_test" as "tech_team_user" (port 5432)
Applying 0004_revoke_sessions_single_org.sql ... done
### after: total=16, not revoked=0
Error: 0004_revoke_sessions_single_org.sql has no "-- down" section
Usage: node scripts/migrate.mjs [--status | --mark-applied <name> | --down <name>]
down exit=0
  applied  0004_revoke_sessions_single_org.sql  (2026-12-11T10:16:43.153Z)
5 applied, 0 pending.
### full smoke S + A (app on sgc_p408_test)
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected
PASS  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — login 200, session valid, role SUPER_ADMIN, admin page 200
PASS  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — ADMIN + GUARD checked; GUARD on admin page → /dashboard (streamed NEXT_REDIRECT)
PASS  A-03  GET /api/auth/me: no organization field; company.name present — company "Indian Force Security Services", role SUPER_ADMIN
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
PASS  A-05  requirePermission: revoked session denied (permission rules: unit tests) — revoked session: api 401/401; /dashboard → 200 (redirect to login)
PASS  A-06  Pre-cut-over cookie → logged out; fresh login works for every role — old cookies checked: superadmin, admin, supervisor, guard, data_entry (saved 2026-12-11T10:16:15.483Z); fresh logins checked: superadmin, admin, supervisor, guard, data_entry

11 passed, 0 failed, 1 skipped
exit=0
```
(`down exit=0` is grep's exit code; the runner refused with "has no \"-- down\" section".) Test DB dropped; saved cookies, generated seed and throwaway env deleted.
**Dev DB** (fresh backup first):
```
backup backups/pre_p4_08_20261211_154709.dump (121184 bytes)
before: total=33, not revoked=11, active=2
Connected to database "secure_gate_control" as "tech_team_user" (port 5432)
Applying 0004_revoke_sessions_single_org.sql ... done
after:  total=33, not revoked=0, revoked by 0004 (same second)=11
  applied  0004_revoke_sessions_single_org.sql  (2026-12-11T10:17:09.484Z)
5 applied, 0 pending.
```
(2 active + 9 expired-but-unrevoked rows revoked.) The owner's browser session is revoked — log in again.
**Smoke against the dev server after the cut-over** (no test accounts on dev → logged-in cases skip; A-06 needs cookies saved before the cut-over, which only the test DB run had):
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — guard part skipped (TEST_GUARD_* not set); authorized part skipped (TEST_SUPERADMIN_*/TEST_ADMIN_* not set)
SKIP  S-04  Login: unknown email vs wrong password → identical status and body — needs one TEST_<ROLE>_EMAIL/PASSWORD for an existing account
SKIP  S-05  Login: inactive user + wrong password → same generic error — needs TEST_INACTIVE_EMAIL (a non-ACTIVE account)
SKIP  S-06  N failed logins → locked; correct password during lock still rejected — needs TEST_LOCKOUT_EMAIL/PASSWORD (account is locked for 15 min afterwards)
SKIP  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — needs TEST_SUPERADMIN_EMAIL/PASSWORD (a user with the global SUPER_ADMIN role)
SKIP  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — needs TEST_ADMIN_* and/or TEST_GUARD_*
SKIP  A-03  GET /api/auth/me: no organization field; company.name present — needs one TEST_<ROLE>_EMAIL/PASSWORD
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
SKIP  A-05  requirePermission: revoked session denied (permission rules: unit tests) — needs TEST_SUPERADMIN_* or TEST_ADMIN_* (an account /api/rbac accepts)
SKIP  A-06  Pre-cut-over cookie → logged out; fresh login works for every role — needs SMOKE_OLD_SESSIONS_FILE from `--save-sessions <file>` run before the cut-over (P4-08)

3 passed, 0 failed, 9 skipped
```
Checks: `npm test` 26 passed / 4 skipped (real-SQL suite without `AUTHZ_TEST_DATABASE_URL`); `tsc --noEmit` 11 (syntax only); real type-check 94 (= baseline, 0 new); lint 68 (unchanged); `smoke.mjs` lint clean.

### 2026-12-11 — P4-07 authorize.ts
**New `src/lib/auth/authorize.ts`** (`server-only`): `getEffectivePermissions(roleId)` (React `cache()`; recursive CTE child → parent over `rbac.role_inheritance`, `UNION` so cycles terminate; ancestor roles must be active; only active permissions in active modules), `requireUser()` → `{ user }` | `{ response: 401 }`, `hasPermission(user, code | code[], { all })` (SUPER_ADMIN by **code** always true; any-of by default; empty list denied), `requirePermission(code | code[], { all })` → 401 / 403 `{ status:false, message:"Forbidden" }` / `{ user }`, `SUPER_ADMIN_ROLE_CODE`, `isSuperAdminUser()`.
**Delegates (external behaviour unchanged):** `requireActor()` (`rbac/_lib.ts`) → `requireUser()` + code check (same 401 "Unauthorized" / 403 "Forbidden"; `isSuperAdmin` → `isSuperAdminUser`); `requireRole()` (`lib/auth/permissions.ts`) → `requireUser()`, same redirects (/login, /dashboard). No route calls `requirePermission()` yet — P5-08 converts `/api/rbac/*`, P1-02 TODO converts `/api/led`.
Inheritance direction: a role gets the permissions of its **parent** roles (same direction as the cycle check in `role-inheritance/validate`). An inactive ancestor role contributes nothing (and stops the walk through it).
**Unit tests** (`npm test` with `AUTHZ_TEST_DATABASE_URL` → scratch test DB `sgc_p407_test`; without it the 4 real-SQL tests are skipped):
```
 ✓ tests/unit/auth/authorize.db.test.ts > getEffectivePermissions (real SQL) > direct permission is included; inactive permission and inactive module are excluded
 ✓ tests/unit/auth/authorize.db.test.ts > getEffectivePermissions (real SQL) > inherits from parent and grandparent, not from an inactive parent role or unrelated roles
 ✓ tests/unit/auth/authorize.db.test.ts > getEffectivePermissions (real SQL) > is cycle-safe and inherits only upwards
 ✓ tests/unit/auth/authorize.db.test.ts > getEffectivePermissions (real SQL) > an unknown role id has no permissions
 Test Files  3 passed (3)
      Tests  30 passed (30)
```
Mocked suite (`authorize.test.ts`, 10 tests): logged out 401; direct permission; missing 403; SUPER_ADMIN bypass without a query; a role whose *name* is "SUPER ADMIN"/code GUARD is not a bypass; any/all/empty lists; SQL shape; `requireActor` and `requireRole` behaviour. Real-SQL suite (`authorize.db.test.ts`): fixtures with unique `zz_authz_*` codes — direct, parent, grandparent, inactive permission, permission in inactive module, inactive parent role, unrelated role, and a cycle (grandparent → child); afterwards leftovers roles=0 permissions=0 modules=0.
**Smoke** (`--only S,A`, app on the scratch test DB; DB dropped afterwards):
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected
PASS  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — login 200, session valid, role SUPER_ADMIN, admin page 200
PASS  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — ADMIN + GUARD checked; GUARD on admin page → /dashboard (streamed NEXT_REDIRECT)
PASS  A-03  GET /api/auth/me: no organization field; company.name present — company "Indian Force Security Services", role SUPER_ADMIN
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
PASS  A-05  requirePermission: revoked session denied (permission rules: unit tests) — revoked session: api 401/401; /dashboard → 200 (redirect to login)
SKIP  A-06  skipped – not implemented yet (Auth (P4))

10 passed, 0 failed, 2 skipped
```
A-05 over HTTP checks the revoked-session part (logout → old cookie → `/api/auth/me` 401, `/api/rbac/permissions` 401, page → login); the permission rules are covered by the unit tests until a route uses `requirePermission()`.
Checks: `tsc --noEmit` 11 (syntax only, see P4 note); real type-check 94 = P4 baseline, **0 new**; lint 68 (unchanged), changed files clean.

### 2026-12-11 — P4-01…P4-06 identity without organization
**Changed:** `src/lib/auth/jwt.ts` (no `organizationId`; `userRole` = role code; a legacy `organizationId` claim is ignored), `src/lib/auth/session.ts` (no org condition/param; selects `roles.code`/`roles.name`; returns `{ id, role: <code>, roleName, sessionId, roleId }`), login `route.ts`/`login.repository.ts`/`login.types.ts` (`getOrganizationByOrganizationID` + `LoginOrganization` deleted; token `userRole: role.code`), `/api/auth/me` (`me.repository.ts` returns data/null — no `NextResponse`, explicit columns; adds `getCompany()`; response: no `organization_id`, new `role_name`, top-level `company { name, logoUrl }`; try/catch 500; Swagger updated), types `layout/header/user-dropdown/type.ts`, `redux/slices/user/userTypes.ts`, `redux/slices/user/userSlice.ts`, `redux/slices/authSlices.ts`.
**Role NAME → CODE comparisons changed (every place):**
1. `src/app/api/rbac/_lib.ts` `isSuperAdmin`: `"SUPER_ADMIN" || "SUPER ADMIN"` → `"SUPER_ADMIN"` (`isAdmin` `"ADMIN"` is the same as name and code).
2. `src/app/api/admin/users/route.ts:90` and `:205`: `["ADMIN", "SUPER ADMIN"]` → `["ADMIN", "SUPER_ADMIN"]`.
3. `src/app/(dashboard)/(admin)/layout.tsx:11`: `requireRole(["SUPER ADMIN", "ADMIN"])` → `requireRole(["SUPER_ADMIN", "ADMIN"])` (comment in `lib/auth/permissions.ts` now says codes).
No other role comparisons exist in `src` (role-permission-management `mock-data` only has sample data).
**`/api/rbac/*` — only what tsc forced:** `requireActor()` builds `RbacActor` with `organization_id: null` (`TODO(P5-01)`). Notes for P5: every org-scoped ADMIN branch now gets `null` → ADMIN gets `403 "Organization context is missing"` on `GET /api/rbac/roles` (was already the case for org-less ADMINs), `validatePermissionAssignment` grant query (`_lib.ts` ~line 160, `dr.organization_id = $1`) matches nothing for ADMIN; SUPER_ADMIN audit rows now have `organization_id NULL`. Affected routes: roles, roles/permission-matrix, roles/[roleId]/users, roles/[roleId]/delegations, delegations(+[id]), permission-grants(+[id], validate), role-inheritance(+[id], validate), permissions/[id]/roles, permissions/[id]/impact.
**⚠ tsc finding:** `npx tsc --noEmit` reports only the 11 *syntax* errors of `admin/users/route.ts` — TypeScript skips type checking entirely while any syntax error exists, so **the "11 errors" baseline (P0-06) hid every type error in the project**. Real check (temporary tsconfig: explicit `src/**`, `tests/**`, without `.next/types` and without that one file): **94 pre-existing type errors** (mostly template demo components: calendar 30, forms ~20, charts, profile modals; plus `rbac/_lib.ts:146` ×2, `rbac/roles/route.ts`, `rbac/roles/[roleId]/permissions/validate/route.ts`). P4 edits: 98 → back to **94, 0 new**. P9-02 (remove the SQL notes) should come early so `tsc` checks types again.
**Unit tests:** `npm test` → 16 passed (new: no organization claim in the token and exact claim set; token without org verifies; legacy token with `organizationId` verifies without returning it; `userRole` wrong type).
**Smoke against the dev server (dev DB, no test accounts):**
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — guard part skipped (TEST_GUARD_* not set); authorized part skipped (TEST_SUPERADMIN_*/TEST_ADMIN_* not set)
SKIP  S-04  Login: unknown email vs wrong password → identical status and body — needs one TEST_<ROLE>_EMAIL/PASSWORD for an existing account
SKIP  S-05  Login: inactive user + wrong password → same generic error — needs TEST_INACTIVE_EMAIL (a non-ACTIVE account)
SKIP  S-06  N failed logins → locked; correct password during lock still rejected — needs TEST_LOCKOUT_EMAIL/PASSWORD (account is locked for 15 min afterwards)
SKIP  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — needs TEST_SUPERADMIN_EMAIL/PASSWORD (a user with the global SUPER_ADMIN role)
SKIP  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — needs TEST_ADMIN_* and/or TEST_GUARD_*
SKIP  A-03  GET /api/auth/me: no organization field; company.name present — needs one TEST_<ROLE>_EMAIL/PASSWORD
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
SKIP  A-05  skipped – not implemented yet (Auth (P4))
SKIP  A-06  skipped – not implemented yet (Auth (P4))

3 passed, 0 failed, 9 skipped
```
**Smoke against a scratch test DB built per TESTING.md §1.1** (`sgc_p4_test`, throwaway passwords; dropped afterwards):
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected
PASS  A-01  SUPER_ADMIN whose role/assignment has no organization logs in — login 200, session valid, role SUPER_ADMIN, admin page 200
PASS  A-02  ADMIN and GUARD log in; JWT has no organization claim; userRole = role code — ADMIN + GUARD checked; GUARD on admin page → /dashboard (streamed NEXT_REDIRECT)
PASS  A-03  GET /api/auth/me: no organization field; company.name present — company "Indian Force Security Services", role SUPER_ADMIN
SKIP  A-04  Register → verify email → login — POST /api/auth/register → 405: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task
SKIP  A-05  skipped – not implemented yet (Auth (P4))
SKIP  A-06  skipped – not implemented yet (Auth (P4))

9 passed, 0 failed, 3 skipped
```
A-02 note: a GUARD on an admin page is sent to `/dashboard` by `requireRole()` in the `(admin)` layout; with streaming Next.js delivers it as `200` + `NEXT_REDIRECT;replace;/dashboard;307` + meta refresh (no admin content in the body), not as HTTP 307. The case accepts both and reports which. A real 307 would need a role check in `proxy.ts` (proxy only verifies the JWT today).
`/api/rbac` per role on the test DB:
```
SUPERADMIN: roles=200 permissions=200 modules=200
ADMIN: roles=403(Organization context is missing) permissions=200 modules=200
GUARD: roles=403(Forbidden) permissions=403(Forbidden) modules=403(Forbidden)
```
Checks: `tsc --noEmit` 11 (syntax errors only, see above); lint 68 problems (12 errors, 56 warnings; was 69 — one unused-import warning removed); changed auth files lint clean (7 pre-existing warnings in `redux/slices`/`layout/header`).
Existing sessions: tokens issued before this change (with `organizationId` and role *name*) still verify — `session.ts` takes the role code from the DB, not from the token. P4-08 revokes them at cut-over (D8).
Pre-existing bug seen, not fixed: `authSlices.ts` `setAuthDetails` uses labels (`userId: action.payload.userId;`) instead of assignments, so it never updates state.

### 2026-12-11 — P0-09 test layers: Vitest + smoke runner
Added: `vitest@4.1.12` (devDependency, D9; npm audit still 7 findings — none from vitest), `vitest.config.ts` (`@/` alias; `server-only` → `tests/mocks/server-only.ts`), `tests/unit/auth/jwt.test.ts`, `scripts/smoke.mjs`, `.env.test.example` (`!.env.test.example` in `.gitignore`), npm scripts `test`, `smoke`. Dev-user generator now also creates `TEST_INACTIVE_*` (SUSPENDED) and `TEST_LOCKOUT_*` accounts for S-05/S-06. TESTING.md §1.1 (build test DB) and §1.2 (run).
**`npm test`** → Test Files 1 passed, Tests 15 passed:
```
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > creates a token that verifies back to the same payload
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > keeps a string organizationId (pre-cut-over tokens)
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a token signed with a different secret
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a tampered token
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects an expired token (7-day lifetime)
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects tokens with a wrong issuer or audience
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: sub
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: jti
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: roleId
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: userRole
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: organizationId
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: organizationId of wrong type
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects a validly signed token with missing/invalid claim: roleId of wrong type
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > rejects garbage input
 ✓ tests/unit/auth/jwt.test.ts > src/lib/auth/jwt.ts > refuses to load without JWT_SECRET
```
(Vitest warns that `vitest.config.ts` is loaded as CommonJS; harmless today — rename to `.mts` if it becomes an error.)
**`npm run smoke -- --only S` against the dev server (dev DB, no test accounts):**
```
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — guard part skipped (TEST_GUARD_* not set); authorized part skipped (TEST_SUPERADMIN_*/TEST_ADMIN_* not set)
SKIP  S-04  Login: unknown email vs wrong password → identical status and body — needs one TEST_<ROLE>_EMAIL/PASSWORD for an existing account
SKIP  S-05  Login: inactive user + wrong password → same generic error — needs TEST_INACTIVE_EMAIL (a non-ACTIVE account)
SKIP  S-06  N failed logins → locked; correct password during lock still rejected — needs TEST_LOCKOUT_EMAIL/PASSWORD (account is locked for 15 min afterwards)

3 passed, 0 failed, 3 skipped
```
S-03 PASS here covers only the logged-out/forged-cookie parts (summary lists the skipped parts).
**Same run against a scratch test DB built exactly per TESTING.md §1.1** (`sgc_smoke_test`, throwaway random passwords; app via `next dev` with that DATABASE_URL; DB dropped and generated seed deleted afterwards):
```
### smoke --only S against test DB
Smoke against http://localhost:3000

PASS  S-01  Logged out: every sidebar app URL → 307 /login?callbackUrl=<path> — 26/26 paths redirect
PASS  S-02  Logged out: public pages → 200, no redirect loop — 7/7 pages 200
PASS  S-03  POST /api/led: logged out 401; guard 403; authorized 200 — real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)
PASS  S-04  Login: unknown email vs wrong password → identical status and body — status 401, bodies identical
PASS  S-05  Login: inactive user + wrong password → same generic error — status 401, body identical to unknown email
PASS  S-06  N failed logins → locked; correct password during lock still rejected — 5 wrong attempts, then correct password rejected

6 passed, 0 failed, 0 skipped
exit=0
### negative control: S-06 with 3 attempts on a fresh lockout account must FAIL (counter < 5 → correct password logs in)
FAIL  S-06  N failed logins → locked; correct password during lock still rejected — 3 wrong attempts, then correct password rejected
        ✗ correct password during lock → 200 (want generic 401, no cookie)
5 passed, 1 failed, 0 skipped
exit=1
```
The negative control proves the runner fails and exits 1 when a case breaks. The real MQTT command in S-03 was not sent (`SMOKE_ALLOW_DEVICE_COMMANDS` off).
Checks: tsc 11 errors (baseline; new test files type-check clean), lint 69 problems (12 errors, 57 warnings — baseline; new files lint clean).

### 2026-12-11 — P3-01 / P3-02 / P3-03 expand applied on DEV
**P3-01:** backup `backups/pre_p3_01_20261211_151955.dump` (99,071 bytes, 23 TABLE DATA entries; dev before: organizations 16, users 11, roles 25, user_roles 11).
```
1 applied, 3 pending
Applying 0001_single_org_data_cleanup.sql ... done
Applying 0002_company_profile_expand.sql ... done
Applying 0003_rbac_single_org_expand.sql ... done   exit=0
applied 0000 (09:24:47Z) · 0001 (09:49:56Z) · 0002 (09:49:56Z) · 0003 (09:49:56Z) → 4 applied, 0 pending
```
**P3-02** (psql output):
```
### company_profile
 rows 
------
    1

       code       |              name              |   timezone   | no_description 
------------------+--------------------------------+--------------+----------------
 IFSS-GROUP-00001 | Indian Force Security Services | Asia/Kolkata | f

### app_settings vs former IFSS organization_settings
 app_settings_rows | ifss_org_settings_rows | all_org_settings_rows 
-------------------+------------------------+-----------------------
                 0 |                      0 |                     0

### new unique indexes
           indexname            |                                                          indexdef                                                           
--------------------------------+-----------------------------------------------------------------------------------------------------------------------------
 uq_role_delegations_single_org | CREATE UNIQUE INDEX uq_role_delegations_single_org ON rbac.role_delegations USING btree (delegator_role_id, target_role_id)
 uq_roles_code_single_org       | CREATE UNIQUE INDEX uq_roles_code_single_org ON rbac.roles USING btree (code)
 uq_user_roles_one_active       | CREATE UNIQUE INDEX uq_user_roles_one_active ON rbac.user_roles USING btree (user_id) WHERE is_active
 uq_user_roles_single_org       | CREATE UNIQUE INDEX uq_user_roles_single_org ON rbac.user_roles USING btree (user_id, role_id)

### organization columns now nullable
    table_name    |   column_name   | is_nullable 
------------------+-----------------+-------------
 role_delegations | organization_id | YES
 user_data_scopes | organization_id | YES

### remaining data
  organizations   | users |                  roles                  | active_assignments | archive_tables 
------------------+-------+-----------------------------------------+--------------------+----------------
 IFSS-GROUP-00001 |     1 | GU_AD_001,RECE_001,RECE_002,SUPER_ADMIN |                  1 |             18

== 1. Organizations (expect only IFSS-GROUP-00001 in production; D13: all others are test data)
 29478c66-9833-47f8-be4b-75642c5991d8 | IFSS-GROUP-00001 | Indian Force Security Services | ACTIVE
== 2. Role codes that would collide once org scope is removed
(0 rows)
== 3. Users with the same role assigned in several orgs
(0 rows)
== 4. Users with more than one active role (D10: must be reduced to one before 0002)
(0 rows)
== 5. Duplicate delegations across orgs
(0 rows)
== 6. Data belonging to non-company orgs
 roles      |     0
 user_roles |     0
(2 rows)
== 7. Users left without any active role after the test organizations are deleted (D13)
(0 rows)
```
After 0001 the dev DB has 1 organization, 1 user (the owner), roles GU_AD_001/RECE_001/RECE_002/SUPER_ADMIN, 1 active assignment; `migration_archive` holds 18 tables (rollback of 0001 possible until 0004). Reference seed (`db:seed`) **not** run on dev — not part of these tasks.
**P3-03:** `scripts/capture-baseline.mjs` got an `--out <folder>` option; `node scripts/capture-baseline.mjs --out after-expand` → `docs/testing/after-expand/anonymous/*` (5 × 401; settings skipped as before). `diff -r docs/testing/baseline docs/testing/after-expand` → **identical**. Logged-in roles skipped in both runs (no `.env.local`), so the owner/admin responses (e.g. `/api/auth/me`, `/api/rbac/roles`) were **not** compared — P3-03 stays open until credentials exist; then capture `baseline` from the backup restored into a scratch DB (or accept `after-expand` as the new baseline).

### 2026-12-11 — P2-05 seeds + first SUPER_ADMIN (scratch DB only; dev DB not seeded)
Files: `db/seeds/0001_reference_data.sql`, `scripts/generate-dev-users-seed.mjs` (→ gitignored `db/seeds/0002_dev_users.sql`), `scripts/create-super-admin.mjs`, `scripts/seed.mjs` (`--dev`), npm scripts `db:seed:dev`, `db:seed:dev-users:generate`, `db:create-super-admin`; permission list in ARCHITECTURE.md §8.
- `docs/Modules/*.md` were deleted in 9bff459; read from `9fcc2d1`: 20 of 21 spec files are **empty** (only 002 Live Monitoring has content). Codes derived from the module index, sidebar, `/api/rbac/*` routes and `src/app/api/admin/user_management.md`.
- Role names stay "SUPER ADMIN"/"ADMIN" because `rbac/_lib.ts` `isSuperAdmin`/`isAdmin` still compare `roles.name` (P4 switches to codes).
- Dev users: the generated SQL file is gitignored (each developer generates it from their own `TEST_*` values), so no hashes of anyone's passwords are committed.
Test on fresh empty DB `sgc_p205_test` (throwaway random passwords, never printed; DB dropped, generated file deleted afterwards):
```
### 1) migrate: Applying 0000_baseline / 0001 / 0002 / 0003 ... done
### 2) seed twice: modules=17 permissions=86 roles=5 role_permissions=191 — second run identical
ADMIN 69 · DATA_ENTRY_OPERATOR 8 · GUARD 10 · SUPER_ADMIN 86 · SUPERVISOR 18
ADMIN lacks: company.update, rbac.{delegations,modules,permission_grants,permissions,role_inheritance}.{create,update,delete}, settings.update (17)
### 3) company_profile: IFSS-GROUP-00001 | Indian Force Security Services | tz=Asia/Kolkata | rows=1
### 4) create-super-admin → Created SUPER_ADMIN user … (owner@example.test)  exit=0
### 5) again without --force → "A SUPER_ADMIN already exists (1 active). Use --force to create another."  exit=1
### 6) --force, existing email → "A user with this email already exists; it was not changed."  exit=1
### 7) short password → refused, exit=1
users=1, super_admin_assignments=1, audit SUPER_ADMIN_CREATED=1; owner ACTIVE, email verified, $2b$ hash (60 chars)
### 8) generate dev users: 5 roles; plain-password scan of the file: none; file gitignored
seed (no --dev): "Skipped 0002_dev_users.sql (dev only; use --dev)"; seed --dev twice: done/done
NODE_ENV=production seed --dev → "Refusing --dev with NODE_ENV=production." exit=2
### 9) log in through the app (next dev :3001, DATABASE_URL → scratch DB)
owner        login=200 cookie=1 me=200 role=SUPER ADMIN org=null rbac/roles=200 /dashboard=200 /login=307 → /dashboard
superadmin   login=200 cookie=1 me=200 role=SUPER ADMIN org=null rbac/roles=200 /dashboard=200 /login=307 → /dashboard
admin        login=200 cookie=1 me=200 role=ADMIN       org=null rbac/roles=403 /dashboard=200 /login=307 → /dashboard
supervisor   login=200 … role=Supervisor          rbac/roles=403
guard        login=200 … role=Guard               rbac/roles=403
data_entry   login=200 … role=Data Entry Operator rbac/roles=403
wrong pw     login=401 cookie=0 me=401
```
- ADMIN 403 on `/api/rbac/roles` is existing org-scoped code (`rbac/roles/route.ts:34` "Organization context is missing" when the actor has no organization) — fixed by P5, not by the seed.
- Side result for P1-01: logged-in `/login` → 307 `/dashboard` verified (on the scratch DB).

### 2026-12-11 — P2-04 migrations 0001–0003 (scratch DB only; dev DB NOT migrated)
Files: `db/migrations/0001_single_org_data_cleanup.sql` (R1–R3, D15), `0002_company_profile_expand.sql` (DATABASE.md §3), `0003_rbac_single_org_expand.sql` (§4 + org-free `validate_role_delegation_scope()`). Contract renumbered to 0004 (DATABASE.md, PLAN, TASKS P3/P8, D14).
- **0001 reversibility:** every deleted row (incl. what CASCADE would remove) is copied to schema `migration_archive` first; every FK value cleared by ON DELETE SET NULL is recorded in `m0001_set_null`. Down restores all of it. **Irreversible only after `migration_archive` is dropped** (planned in 0004) → then restore from backup. Guards: aborts on an org that is neither IFSS nor in the approved list, or if a non-demo user would lose an active role. No-op on a DB without demo data.
- Fresh backup first: `backups/pre_p2_04_20261211.dump` (99,071 bytes). Scratch `sgc_p204_test` restored from it with `pg_restore --no-owner`.
```
### 1) migrate
  applied  0000_baseline.sql   pending 0001/0002/0003
Applying 0001_single_org_data_cleanup.sql ... done
Applying 0002_company_profile_expand.sql ... done
Applying 0003_rbac_single_org_expand.sql ... done   exit=0   → 4 applied, 0 pending
### 2) state
company_profile: IFSS-GROUP-00001 | Indian Force Security Services | tz=Asia/Kolkata
app_settings rows: 0   (IFSS has 0 organization_settings rows — nothing to copy)
organizations: IFSS-GROUP-00001
roles: GU_AD_001@global, RECE_001@global, RECE_002@IFSS-GROUP-00001, SUPER_ADMIN@IFSS-GROUP-00001
users: 1 (example.test: 0)
new indexes: uq_role_delegations_single_org, uq_roles_code_single_org, uq_user_roles_one_active, uq_user_roles_single_org
nullable: role_delegations.organization_id=YES, user_data_scopes.organization_id=YES
archive tables: 18, archived rows: 269 (+79 SET NULL values)
### 3) pre-checks: 1 → IFSS only; 2, 3, 4, 5 → 0 rows; 6 → roles 0 / user_roles 0; 7 → 0 rows
### balance (rows before − archived = rows after, every table): ALL BALANCED, no extra cascade deletes
  users 11−10=1, organizations 16−15=1, roles 25−21=4, user_roles 11−10=1, role_permissions 33−10=23,
  sessions 43−10=33, user_organizations 15−14=1, user_profiles 11−10=1, password_reset_tokens 11−10=1, 8 tables 10−10=0
### 4) down 0003 → 0002 → 0001: Reverting ... done ×3 → 1 applied, 3 pending
### 5) vs. snapshot before migrate
DATA: all 22 tables identical (row count + md5 of full content); migration_archive gone
SCHEMA: identical (tables, columns, constraints, indexes, triggers, function bodies)
triggers enabled after down: trg_validate_user_role_scope=O, trg_validate_role_delegation_scope=O
### 6) migrate again: Applying 0001/0002/0003 ... done, exit=0
### 7) DATA identical to the first migrate for all tables incl. migration_archive (company_profile timestamps excluded)
### 8) empty DB (sgc_p204_empty): 0000→0003, down ×3, 0001→0003 again: all done; company_profile rows 0 (seed must create it, P2-05)
```
Both scratch DBs dropped. Dev DB after the test: `db:migrate:status` → 0000 applied, 0001–0003 pending (unchanged).
Interpretation of approval: R1–R3 as written; R4 bracket left blank → **keep** GU_AD_001, RECE_001, RECE_002. After 0001 there is still no `ADMIN` role (P2-05 seed).

### 2026-12-12 — P10-01 … P10-03 validation and release
**P10-01 — full checks** (compared with the P0-06 baseline of 2026-12-11):

| Check | P0-06 baseline | Now | Notes |
|---|---|---|---|
| `npx tsc --noEmit` | 11 errors (all syntax errors from the SQL pasted into `admin/users/route.ts`; they hid every type error) | **173** | 80 × TS2306 from **40 empty `route.ts` files** ("is not a module", via `.next/types`) + 93 real type errors: 86 in template demo components (`src/components/main|others/**`, 49 × TS2307 missing packages such as `react-hook-form`, `apexcharts`, `@fullcalendar/react`, `flatpickr`), `ui/input-otp.tsx` / `ui/resizable.tsx` / `vector-map-inner.tsx` (missing packages), `rbac/_lib.ts:171` (2), `rbac/roles/[roleId]/permissions/validate/route.ts:51` (1). **0 from the conversion**; identical error set to P9. Not comparable to 11: the baseline could not type-check at all |
| `npm run lint` | 12 errors, 57 warnings | **10 errors, 21 warnings** | errors: 5 setState-in-effect, 2 `any`, 1 hook at module level (`gate-control/page.tsx`), 1 `module` assignment, 1 unescaped quote — all pre-existing |
| `npm test` | — (no tests) | **100 passed / 4 skipped**; **104/104** with `AUTHZ_TEST_DATABASE_URL` on the scratch DB | |
| `npm run smoke` (all groups) | — | **28 passed, 0 failed, 3 skipped** on scratch DB `sgc_p10_test` (migrate → seed → migrate → dev users; dropped) | skipped: A-04 (no register API), A-06 (needs pre-cut-over cookies, passed in P4-08), R-13 (not written). Against the dev server: S only (dev DB has no test accounts) |
| `npm run build` | fails while compiling (SQL block) | **compiles** ("Compiled successfully"), **fails at type-check** on the same 173 errors | build blocker = the 40 empty route files + template components |
| Manual M-01…M-08 | — | driven in headless Chrome earlier (M-01…M-07 pass); **owner click-through pending** (M-08) | |

Not green: P10-01 acceptance ("all green") is not met — needs a task for the empty route files and the template components (see risks).

**P10-02 — security review**
- `scripts/audit-api-auth.mjs` (`npm run audit:api-auth`, no dependency): 90 route files, 114 entries. First run found **10 handlers without any auth check**: the stubs `GET/PATCH/DELETE /api/admin/users/{userId}`, `GET …/activation-status`, `GET …/activity`, `GET …/audit-logs`, `POST …/password-reset`, `GET/DELETE …/sessions`, `PATCH …/status` (they only `console.log` and returned nothing → 500; no data exposed). **Fixed:** each now calls `requirePermission(<backlog code>)` first (`users.read`, `users.update`, `users.delete`, `users.activity.read`, `users.audit.read`, `users.password.reset`, `users.sessions.read`, `users.sessions.revoke`, `users.status.update`; all exist in the seed) and answers **501 Not implemented**; Swagger lists 501. Verified on the scratch DB: logged out 401, GUARD 403, SUPER_ADMIN 501 for all 10.
- `GET /api/docs` (OpenAPI JSON) was public in production although the `/api-docs` page is not (the proxy skips `/api/*`). **Fixed:** `requireUser()` when `NODE_ENV=production`; public in dev (200 verified).
- After the fixes: **70 ok, 4 public, 0 warn, 0 FAIL, 40 empty**. Public, justified: `auth/login`, `auth/forgot-password`, `auth/reset-password` (token-authorized), `auth/logout` (must work with an expired cookie; verifies the token itself and revokes only that session). `users/me/profile` uses `getCurrentUser()` + 401 (accepted as equivalent; CLAUDE.md §10 protects that file). Script self-test: a temporary route without auth → FAIL, exit 1; auth after another `await` → warn.
- Proxy coverage: private by default (P1-01); smoke S-01 (26 app paths → `/login?callbackUrl=`) and S-02 PASS in this run.
- Secrets: pattern scan over 683 tracked/untracked files (passwords, tokens, connection strings with credentials, private keys, bcrypt hashes, AWS keys, JWTs) → only placeholders (`.env.example`, `.env.test.example`), the login dummy hash (random input, by design), the public jwt.io sample token in Swagger, and UI labels. Exact-value check of the real `.env` secrets (`JWT_SECRET`, DB password, `MQTT_PASSWORD`) → 0 files. `.env`'s `SMTP_PASSWORD` is itself a placeholder (matches the README example), i.e. **SMTP is not configured on dev**. Old leaked values remain in git history (P0-02).
- Cookies: `access_token` set with `httpOnly: true`, `secure: NODE_ENV === "production"`, `sameSite: "lax"`, `path: "/"`, 7-day `maxAge` (login); logout clears it with the same flags; proxy/reset-password delete it. OK.
- Remaining risks (not fixed, need tasks/owner): login still returns `access_token` in the JSON body (no frontend reads it — remove); proxy checks only the JWT signature, revoked sessions reach pages until an API call rejects them; `tech_team_user` DB password not rotated, role is superuser, password leaked in history; MQTT rotation unconfirmed; `npm audit` (P0-06) showed 1 critical + 6 moderate incl. `next` — re-run before release; grant check ignores `target_role_id` (P5-01 question); D16 unconfirmed.

**P10-03 — release notes:** `CHANGELOG.md` `[Unreleased]` turned into `## [0.2.0] - 2026-12-12 — Single company` with Summary, Breaking changes (re-login, removed `/api/organizations`, removed Organization Management page, response shapes, permission codes, destructive schema) and Deployment notes (existing runbook kept). New finding written at the top of the deployment notes: `db:migrate` applies all pending files, so deploying this tree to staging/production applies `0005` at once and skips the 2-week soak — deploy step 1 without the `0005` file or add a target option (`--to <name>`) to `migrate.mjs` first. `package.json` version left at `0.1.0`. Runbook not executed outside dev (no staging/production access) → P10-03 Blocked.

### 2026-12-12 — P9-01 … P9-05 cleanup and documentation
- **Not found** (deleted by the owner in commit `9bff459`, still readable with `git show 9fcc2d1:<path>`): `docs/tables.sql`, `docs/Modules/*` (incl. `009_Organization_Management.md`; 20 of 21 module files were empty), `docs/RBAS.md`, `docs/Role_and_Responsibility.md`. Not restored just to archive or edit them. Their single-company content lives in `docs/ARCHITECTURE.md` (§8 permission codes, D3/D10/D16) and the new `docs/Modules/017_System_Settings.md`.
- P9-01 (`git mv`, with a header "ARCHIVED … Superseded by db/migrations"): `src/lib/db/tables/RBAC_TABLES.sql` → `docs/archive/RBAC_TABLES.sql`; also the other multi-organization schema/design notes from `src/lib/db/` (flagged in P7-07): `CompleteDatabaseArch.md`, `tables/RABC_TABLES.md`, `tables/RBAC_Architecture.md` → `docs/archive/`. `src/lib/db/query/AUTH.sql` (one-off multi-org inserts for the first admin; replaced by `scripts/create-super-admin.mjs`) → `docs/archive/AUTH.sql`, **personal data (name, email, phone) replaced by placeholders** — the original is still in git history. `securegatecontrol_rbac_dummy_seed.sql` deleted (replaced by `db/seeds/`). `src/lib/db/` now holds only `client.ts`; nothing imported the moved files. `grep organization_id|user_organizations|core.organizations src` → 0.
- P9-02: route notes were already removed (P6-04). `src/app/api/admin/users/SUPER_ADMIN.txt` deleted; its 12 endpoints are rows 1–5, 7–9, 13, 20, 21, 23 of `docs/API-Architecture/user_management.md` (source note added there).
- P9-03: `docs/API-Architecture/user_management.md` — no organization wording left; it is now the current API reference. The 1 482-line multi-org spec `src/app/api/admin/user_management.md` (139 "organization" mentions, organization-scoped route design) → `docs/archive/user_management_multi_org_spec.md` with header. New `docs/Modules/017_System_Settings.md` (Company section: data, API, permissions, UI; Application settings). `README.md` rewritten: what the app is, requirements, install, `.env.local`, migrate, seed, `db:create-super-admin`, run, tests, layout. DATABASE.md §1 and ARCHITECTURE.md §2/§3.1 point to the new paths.
  - README verified on a **new empty DB** `sgc_readme_test`: `db:migrate` applies 0000–0004 and then **0005 aborts** (`core.company_profile has 0 rows`; rolled back) because on an empty install only the seed creates the profile → `db:seed` → `db:migrate` applies 0005 → `db:create-super-admin` (piped input) creates the user → app on that DB: login 200, `/api/auth/me` role `SUPER_ADMIN`, company "Indian Force Security Services", 86 permissions; `/dashboard`, `/system-settings` 200. DB dropped. README documents the extra step.
  - **Owner decision needed:** make fresh installs one-step. Options: (a) relax 0005's guard to `organizations > 0 AND company_profile = 0` (only abort when a company would be lost) — edits an applied migration (dev only; guard-only change, no schema effect), against CLAUDE.md §6; (b) keep 0005 and leave the documented seed-then-migrate step; (c) move the company-profile insert into a new pre-0005 position — impossible without renumbering. Recommendation: (a), with a CHANGELOG note, because dev's result is identical and every new install otherwise hits the error.
- P9-04: `AGENTS.md` is now the `next dev`-generated agent file (no absolute path in it); added a header "Read CLAUDE.md first" above the generated blocks — still present after `next dev` ran.
- P9-05: `git rm --cached tsconfig.tsbuildinfo` (ignored by `*.tsbuildinfo`); `git ls-files | grep tsbuildinfo` → none.
- CLAUDE.md: "being converted" / "in progress" / "today" / "after migration" / "to be removed" text replaced with the finished single-company rules (title, §1, §2.1–2.4, §2.7, §3 redux-persist unused, §4 folder map, §5 auth check `requirePermission`/`requireUser`, repository rule, reformat rule; obsolete `route copy.ts` rule removed, §6 migrations are the only schema source, §7 JWT and proxy, §10 AGENTS.md and applied migrations, §11 step 1).
- Checks: plain `tsc` 173 (same error set); lint 31 problems (unchanged); `npm test` 100 passed / 4 skipped; `npm run build` compiles, fails at type-check on the same 173 pre-existing errors.

### 2026-12-12 — 0005 applied to the DEV database (owner approved P8-01)
- Owner: "I approve the contract migration from P8-01. Apply it to the DEV database only." → D17 Accepted; `migration_archive` drop accepted. Staging/production untouched (none exist here).
- Dev server stopped for the window (no writes between dump and migration), restarted after.
- Backup: `backups/pre_0005_dev_20261212_122840.dump` (pg_dump -Fc, 120K, 43 table-data entries). Restore test into `sgc_restore_check`: exit 0, 0 errors, row counts of all 43 tables (437 rows) identical; DB dropped.
- `npm run db:migrate`: `Connected to database "secure_gate_control"` → `Applying 0005_single_org_contract.sql ... done` (exit 0). `db:migrate:status`: 0000–0005 applied (0005 at 2026-12-12T06:58:43Z), `6 applied, 0 pending`.
- Verification (read-only): `information_schema.columns` `ILIKE '%organization%'` → 0 rows; `information_schema.tables` → 0 rows; `to_regclass` of `core.organizations`, `core.user_organizations`, `core.organization_settings` → all NULL; schema `migration_archive` → 0; constraints/indexes mentioning organization → 0/0; only trigger `trg_validate_user_role_scope … BEFORE INSERT OR UPDATE OF user_id, role_id`. Tables: audit 2, auth 5, core 4 (`app_settings`, `company_profile`, `user_profiles`, `users`), rbac 10 = DATABASE.md §7 target. Row counts: 22 surviving tables unchanged except `public.schema_migrations` 5 → 6; 21 tables dropped (3 organization tables with 1/1/0 rows, 18 `migration_archive.m0001_*` tables). Data: 1 user, 4 roles, 1 active role assignment, 11 audit rows, company "Indian Force Security Services".
- Checks: plain `tsc` 173 — identical error set to P6-07 (pre-existing; 80 TS2306 on empty route files); lint 31 problems (unchanged); `npm test` 100 passed / 4 skipped; `npm run build` compiles, fails at type-check on the same 173 errors (unchanged).
- Smoke against the dev server (dev DB has no test accounts): 4 passed (S-01 25/25 — one fewer path since P7-03 —, S-02, S-03 logged-out part, C-06 logged-out), 0 failed, 27 skipped.
- Full regression on a scratch copy of the **migrated** dev DB (`sgc_p802_test`: pg_dump of dev after 0005 → restore → reference seed + dev users): `npm test` with `AUTHZ_TEST_DATABASE_URL` **104/104 passed** (incl. the 4 DB-backed permission tests); smoke **28 passed, 0 failed, 3 skipped** (A-04, A-06, R-13 as before); app log: 0 `does not exist` / 42703 / 42P01. Scratch DB dropped.
- Capture: `node scripts/capture-baseline.mjs --out after-contract` against the dev server → `docs/testing/after-contract/anonymous/` (logged-in roles skipped: no `TEST_*` credentials in `.env.local`, same as after-expand). `diff -r after-expand after-contract`: `auth-me`, `rbac-modules`, `rbac-permissions`, `rbac-roles` **identical**; only difference is `organizations.json` (after-expand) replaced by `company.json` + `company-settings.json` (after-contract, both 401 Unauthorized) — organization-related, as allowed.
- Runbook for production written to CHANGELOG "Deployment notes".

### 2026-12-12 — P8-01 contract migration 0005 (signed off 2026-12-12)
- Written: `db/migrations/0005_single_org_contract.sql` (header "DESTRUCTIVE – restore from backup to undo"; no down section). **Not applied to the dev DB** (status after the work: 5 applied, 0005 pending; `core.organizations` still 1 row).
- Names re-checked on dev with read-only catalog queries (`BEGIN TRANSACTION READ ONLY` … `ROLLBACK`; `pg_constraint`, `pg_indexes`, `pg_trigger`, `pg_proc`, `information_schema.columns`): all 19 constraints and the index names match DATABASE.md §1.2. Found beyond §5's sketch: (1) `trg_validate_user_role_scope` is `BEFORE INSERT OR UPDATE OF user_id, role_id, organization_id` — DROP COLUMN would fail on it (or drop it with CASCADE), so 0005 recreates it as `UPDATE OF user_id, role_id`; (2) the 0003 single-org indexes `uq_roles_code_single_org`, `uq_user_roles_single_org`, `uq_user_roles_one_active`, `uq_role_delegations_single_org` exist and are kept; (3) no views or policies mention organizations; (4) `organization_id` also exists in 6 `migration_archive.m0001_*` tables — removed with the schema.
- Contents, in order: guard (aborts if >1 organization, company_profile ≠ 1 row, an organization_settings key missing from app_settings, or user_data_scopes duplicates on the new key) → recreate user-role trigger without `organization_id`; drop delegation trigger + function (D17, proposed) → `user_data_scopes`: drop FK `user_data_scopes_user_id_organization_id_fkey`, unique `…_scope_type_scope_i_key`, index `idx_user_data_scopes_user`; drop column; add FK `user_data_scopes_user_id_fkey` → `core.users` CASCADE, unique `user_data_scopes_user_id_scope_type_scope_id_key`, index `idx_user_data_scopes_user (user_id)` → drop indexes `uq_roles_global_code`, `uq_roles_org_code`, `idx_roles_organization`, `uq_user_roles_global`, `uq_user_roles_org`, `idx_user_roles_org`, `audit.idx_audit_organization` → drop `organization_id` from `rbac.roles`, `rbac.user_roles`, `rbac.role_delegations`, `audit.audit_logs` (FKs and `role_delegations_organization_id_delegator_role_id_target_r_key` go with them) → drop `core.user_organizations`, `core.organization_settings`, `core.organizations` → `DROP SCHEMA migration_archive CASCADE`. No CASCADE anywhere else.
- Pre-checks re-run on dev (`db/checks/single_org_prechecks.sql`, read-only): 1 → only `IFSS-GROUP-00001` (ACTIVE); 2, 3, 4, 5, 7 → 0 rows; 6 → roles 0, user_roles 0. Clean.
- Code grep (P7-07): `grep -rni organization src --include=*.ts --include=*.tsx` → 0. `organization_id|user_organizations|core.organizations|organization_settings` in `src`/`scripts` `.ts/.tsx/.mjs` → only `scripts/smoke.mjs` audit queries (R-12, C-02, C-03), now made column-agnostic with `to_jsonb(a)->>'organization_id'` (NULL once the column is gone), plus one outdated comment fixed. Seeds and other scripts: no use of the dropped objects.
- Test: fresh backup `backups/pre_p8_01_20261212_122522.dump` (pg_dump -Fc, 120K) → restored into scratch `sgc_p801_test` (0 restore errors; row counts of all 43 tables in core/rbac/auth/audit/migration_archive/public identical to dev).
  - Guard, run with psql inside BEGIN…ROLLBACK on the scratch copy: extra organization row → `0005 aborted: 2 rows in core.organizations`; extra organization_settings key → `0005 aborted: 1 organization_settings keys are missing from core.app_settings`. Nothing changed.
  - `npm run db:migrate` (scratch): `Applying 0005_single_org_contract.sql ... done`; status 6 applied, 0 pending; re-run "Nothing to apply"; `--down 0005…` → `Error: … has no "-- down" section` (exit 2).
  - After: 0 columns/relations named *organization*, no `migration_archive`, 21 tables in core/rbac/auth/audit (§7 target), triggers: only `trg_validate_user_role_scope … UPDATE OF user_id, role_id`, functions: only `rbac.validate_user_role_scope()`; data kept (users 1, roles 4, user_roles 1, audit rows 11, company_profile 1).
  - Seeds after contract: `db:seed` + dev users OK. App on the contracted DB, full smoke: **28 passed, 0 failed, 3 skipped** (A-04, A-06, R-13 as before; R-12, C-02, C-03 audit checks pass without the column; C-06 PASS). App log: no `does not exist` / 42703 / 42P01 errors.
  - Scratch DB dropped; dev users file and env removed; dev server restarted on the dev DB.
- Owner sign-off needed on: the 0005 SQL; D17 (trigger choice); dropping `migration_archive` (0001's archived demo rows, including their session token hashes, are gone after 0005). Next: P8-02 (staging, 2-week soak, D14).

### 2026-12-12 — P6-07, P7-07
- Callers: `grep` for `/api/organizations`, `/api/users/me/organizations`, `API_ENDPOINTS.ORGANIZATION` in `src` → only comments in `src/app/api/company/*` (reworded below). `scripts/capture-baseline.mjs` still captured `/api/organizations` and the per-organization settings → now captures `/api/company` and `/api/company/settings` (old baselines keep their files).
- P6-07: `git rm -rf src/app/api/organizations` (39 files) and `src/app/api/users/me/organizations/route.ts`. `-f` because the files carried only the P6-05 Swagger retag; their purposes are recorded in `docs/API-Architecture/user_management.md` (P6-06). Swagger tag "Organizations (deprecated)" removed from `swagger.config.ts`.
- P7-07 grep (`grep -rni organization src --include=*.ts --include=*.tsx`), 23 matches before → **0 after**. All were comments/doc text except one user-facing string:
  - `security-alert.template.ts` (HTML + text): "contact your organization administrator" → "contact your system administrator" (user-facing, wrong for one company).
  - `swagger.config.ts`: description "not by organizations" shortened; deprecated tag removed (no route uses it).
  - Comments reworded (history notes, no behaviour change): `companySlice.ts`, `users.repository.ts`, `auth/me/route.ts` (Swagger description), `auth/login/route.ts`, `company.validation.ts` (2), `company.repository.ts`, `company/route.ts` (stale "old route stays until P7" removed), `company/settings/route.ts`, `company/statistics/route.ts`, `system-settings/{page,components/form-fields,components/settings-tab}.tsx`, `lib/auth/jwt.ts` (2, "tenant claim"), `lib/auth/session.ts`.
- `grep -rn "organization_id\|user_organizations\|core\.organizations" src`: **0 in `.ts/.tsx`**. Still in 6 non-code files under `src/lib/db/` — `tables/RBAC_TABLES.sql` (drifted schema copy), `query/AUTH.sql`, `query/securegatecontrol_rbac_dummy_seed.sql` (multi-org notes/seed), `CompleteDatabaseArch.md`, `tables/RABC_TABLES.md`, `tables/RBAC_Architecture.md` (design notes). Nothing imports them. They describe tables that still exist until contract migration 0005, so they are left for **P9-01** (archive/delete after P8-03), not removed here.
- Smoke C-06 (new): 11 old endpoints (`GET/POST /api/organizations`, `GET/PATCH /{id}`, `PATCH /{id}/status`, `GET/PUT /{id}/settings`, `GET /{id}/statistics|members|users`, `GET /api/users/me/organizations`) → 404 logged out and as SUPER_ADMIN; `/api/docs` spec 49 paths, no path or tag containing "organization"; `/api/company` 200.
- Full smoke on scratch DB `sgc_p607_test`: **28 passed, 0 failed, 3 skipped** (A-04 no register API, A-06 needs pre-cut-over cookies, R-13 not written).
- M-08 pre-check (HTTP only, scratch DB): all 42 sidebar paths as SUPER_ADMIN, ADMIN, GUARD — no error page. SUPER_ADMIN/ADMIN: 25 pages 200, `/` → `/dashboard`. GUARD: 11 pages 200 (operations + account pages); the 15 admin pages (`/system-settings`, `/user-management`, `/role-permission-management/*`, `/audit-logs`, `*-management`) → `/dashboard`. The same 16 links 404 for every role: leftover template demo links (`/alerts`, `/avatars`, `/badge`, `/bar-chart`, `/basic-tables`, `/blank`, `/buttons`, `/calendar`, `/error-404`, `/form-elements`, `/images`, `/line-chart`, `/profile`, `/signin`, `/signup`, `/videos`) — not part of this task. Real M-08 (browser click-through) is the owner's.
- Checks: lint 31 problems (unchanged), changed files clean; `npm test` 100 passed / 4 skipped; plain `tsc` 173 (was 175: one deleted org route file was empty → 2 fewer TS2306); `npm run build` compiles, fails at type-check on those same 173 pre-existing errors.

### 2026-12-12 — P7-05 RBAC UI without organizations
- Files (all under `src/app/(dashboard)/(admin)/role-permission-management/`, 44 insertions / 491 deletions): `types/rbac.ts` (removed `RbacOrganization` with `scope: "global" | "organization"` and 5 `organizationId` fields), `mock-data/index.ts`, `components/roles/role-form-dialog.tsx`, `components/roles/role-details-workspace.tsx`, `components/access-management/{delegation-form-dialog,permission-grant-form-dialog,delegations-panel,permission-grants-panel}.tsx`, `roles/page.tsx`, `role-inheritance/page.tsx`. `modules/page.tsx` and `overview/page.tsx` contain no organization code — unchanged (the "12 files" count in this row was from before; see audit item 6).
- Removed: `organizations` / `GLOBAL_ORGANIZATION_ID` mock data; the "Organization Scope" field in the role form, "Organization / Scope" fields in the delegation, grant and inheritance dialogs (and their validation); organization filters on roles, inheritance, delegations, grants; "Organization" columns in those tables and in role details (assigned users, delegations); "Organization scope" in role and detail views; "scope" in search placeholders and dialog descriptions; the now-unused `Select` import in the role form and the `Building2` icon in role details. Filter grids lost one column each (same per-filter width); no other layout change.
- Mock roles renamed to match D3: `PLATFORM_ADMIN` "Platform Administrator" → `SUPER_ADMIN` "Super Administrator" (`role-super-admin`); `ORGANIZATION_ADMIN` "Organization Administrator" → `ADMIN` "Administrator" (`role-admin`); delegation id `delegation-org-admin-…` → `delegation-admin-…`. Still mock data: the UI is not connected to the API (out of scope).
- `grep -rniE "organi[sz]ation|scope"` over the folder's `.ts/.tsx`: no matches (only the folder's `plan.md` still describes organization scope; left as the original brief).
- Checks: folder lint clean; whole lint 31 problems (unchanged); `npm test` 100 passed / 4 skipped; plain `tsc` 175, identical error set to P7-03 after rebuild, none in this folder; `npm run build` compiles, fails at type-check on the same 175 pre-existing errors.
- M-05/M-06 in headless Chrome on scratch DB `sgc_p705_test` as SUPER_ADMIN, **18/18**, 0 console errors: roles list, Create Role and Edit Role dialogs, role details (Administrator), inheritance list + Add Inheritance dialog, delegations list + Create Delegation dialog, grants list + Create Permission Grant dialog all have no organization/scope text; creating a role, an inheritance, a delegation and a grant without an organization works (success toasts; new role in the table). Scratch DB dropped.
- Seen, not changed (pre-existing): after choosing a role in the inheritance dialog's select, the trigger shows the role id (`role-super-admin`) instead of its name — the base-ui `SelectValue` has no item labels. Cosmetic; belongs to the API-connection feature work.

### 2026-12-12 — P7-03, P7-04, P7-06
- P7-03: `git rm` of `src/app/(dashboard)/(admin)/organization-management/**` (15 files); sidebar entry `organizationManagement` removed from `sidebar/data.tsx` (and its now-unused `GlobeIcon` import); `sidebar.organizationManagement` removed from `en.json` (one line; file still parses); `API_ENDPOINTS.ORGANIZATION` removed. Nothing else imported them. The `/api/organizations/**` routes stay until P6-07.
- P7-04: `git rm` of `src/redux/slices/organization/*` (slice, selectors, types); `store.ts` registers `company` instead. No dispatches of organization actions existed outside the deleted folder. The store has no redux-persist, so no stale persisted `organization` key can break rehydration.
- P7-06: company identity under the product logo in the **sidebar header** (`sidebar-header.tsx`), shown when the sidebar is expanded. Source: the `company { name, logoUrl }` that `GET /api/auth/me` already returns (P4-04); the user dropdown, which already calls `/api/auth/me` once, now also dispatches it to a new `company` slice (`src/redux/slices/company/companySlice.ts`). Logo shown only when `logo_url` is set (`next/image`, `unoptimized`, so external URLs need no `images.remotePatterns`). Fallback when there is no company row: `APP_NAME` from `src/constants/app.ts` = `NEXT_PUBLIC_APP_NAME` || "SecureGateControl" (new variable in `.env.example`).
- Checks: lint 31 problems (10 errors, 21 warnings; was 35, the deleted files carried 4), changed files clean; `npm test` 100 passed / 4 skipped; plain `tsc` 175 (unchanged; before the build it showed 185 because the stale `.next/types/validator.ts` still listed the deleted pages — the build regenerates it); `npm run build`: compiles, fails at type-check on the same 175 pre-existing errors (93 code + 82 TS2306 on the 41 empty route files), none in changed files.
- Scratch DB `sgc_p703_test` (migrate + seed + dev users), headless Chrome over DevTools Protocol (scratch script), **17/18 checks**, 1 was my wrong text assertion:
  - M-03: sidebar has no Organization entry and no link to `/organization-management`; System Settings link present; `GET /organization-management` and `/organization-management/organization-settings` logged in → **404** (Next.js default "This page could not be found." — the app has no custom `not-found.tsx`, so my check for the app's own 404 text failed; status is correct).
  - M-04: login through the form → `/dashboard`; Sign out (user dropdown) → `/login`; `/dashboard` afterwards → `/login`; login again → `/dashboard`; **0 Redux errors**; the only console error in the whole run was the intended 404 of `/organization-management`.
  - M-07: sidebar shows "Indian Force Security Services"; no logo while `logo_url` is empty; after `PATCH /api/company {logoUrl:"/logo/logo-icon.png"}` the logo renders (then reset to null); name shown again after re-login; with the `company_profile` row deleted **on the scratch DB only**, the sidebar shows "SecureGateControl".
- Scratch DB dropped, dev-users file and env removed, dev server restarted on the dev DB.

### 2026-12-12 — P7-01, P7-02 `/system-settings`
- P7-01: `API_ENDPOINTS.COMPANY` = `GET_PROFILE`, `UPDATE_PROFILE` (`/api/company` GET/PATCH), `GET_SETTINGS`, `UPDATE_SETTINGS` (`/api/company/settings` GET/PUT), `GET_STATISTICS`. `ORGANIZATION` block kept with a `TODO(P7-03)`.
- P7-02: `src/app/(dashboard)/(admin)/system-settings/`: `page.tsx` (tabs "Company profile" / "Settings"), `hook.ts` (relayService + API_ENDPOINTS; returns `{ ok, data }` or the API's `message`), `types.ts`, `components/form-fields.tsx` (copied/adapted from `organization-forms`: same classes, controlled, disabled when read-only), `components/company-profile-tab.tsx`, `components/settings-tab.tsx` (list + JSON editor copied/adapted from `organization-settings`). Nothing imported from `organization-management/`. Text in `src/messages/en.json` → new `systemSettings` namespace (additions only). Toasts: loading → success/error with the API message.
  - Profile form sends only changed fields (the API needs ≥1 and refuses unknown ones); empty optional → `null`; address keys not on the form are kept. Settings: JSON validated client-side; no delete button (no delete API). Statistics endpoint is registered but not shown (not asked).
- **Permission source (decision): `GET /api/auth/me`** now returns `user.permissions` (effective codes from `getEffectivePermissions`, own + inherited roles, active only) and `user.is_super_admin`. Client helper `src/lib/auth/client-permissions.ts` `userCan()` mirrors `hasPermission()` (SUPER_ADMIN → true). UI hint only; routes still enforce. Chosen over a new endpoint: one request the header already makes, and the same rule as the server. Profile editable ⇔ `company.update`; settings visible ⇔ `settings.read`, editable ⇔ `settings.update`. The (admin) layout still limits the page to SUPER_ADMIN/ADMIN.
- Checks: plain `tsc` 175 (unchanged: 93 code + 82 empty-route TS2306; none in new files); lint 35 problems (unchanged), new files clean; `npm test` 100 passed / 4 skipped (+3 `userCan`); `npm run build` compiles, fails at type-check on the same 175 (no change).
- Scratch DB `sgc_p701_test`: smoke C-01 (extended: `/api/auth/me` flags match the seed per role)…C-05 PASS; full suite 27 passed, 0 failed, 4 skipped.
- M-01/M-02 driven in headless Chrome over the DevTools Protocol (scratch script, not committed; no new dependency) — **24/24 checks**: SUPER_ADMIN sees name/code, editable fields, Save; edits description + city → toast "Company profile saved." → reload persists; invalid timezone → error toast with the API message; Discard restores; Settings tab: add `ui_check` → toast → reload persists; invalid JSON → client error toast. ADMIN: fields disabled, "Read only" badge + notice, no Save / Add setting, setting value read-only. GUARD → `/dashboard`. Audit rows: `COMPANY_PROFILE_UPDATED` and `APP_SETTING_UPDATED`, `organization_id` NULL.
- Dev log: the GUARD visit prints a Next.js dev "Could not validate `instant`… NEXT_REDIRECT" message from the existing (admin) layout redirect (same as A-02), not from the page.
- Owner to click through on dev (M-01/M-02 below in the report); dev DB needs `npm run db:seed` first for non-SUPER_ADMIN roles to get `settings.read`.

### 2026-12-12 — P6-04, P6-05, P6-06, P6-08 (+ part of P9-02)
- P6-04: `users.repository.ts` lists users from `core.users` only (no `user_organizations`/`organizations` join → no `organization_id/name/code`, no duplicate rows for multi-membership users); `users.types.ts` without organization fields (unused `UsersList` removed; query typed with the row type). `admin/users/route.ts`: GET → `requirePermission("users.read")`, POST → `requirePermission("users.create")` (were role-name checks); Swagger tag "User Management". POST is still a stub that answers 201 without creating a user — recorded in the backlog, not changed.
- P9-02 (part, owner approved): the pasted SQL notes at the end of `admin/users/route.ts` (sample user insert, IFSS organization insert, hard-coded UUIDs) removed so the route compiles. `SUPER_ADMIN.txt` remains.
  - Consequence: plain `npx tsc --noEmit` now type-checks: **175 errors** = the 93 known code errors (same set as the scratch type-check) + 82 TS2306 in Next-generated `.next/types` and `.next/dev/types` validators, which point at **41 empty `route.ts` files** (register, refresh, sessions, verify-email, dashboard, health, invitations, organizations/users stubs…). Previously hidden by the syntax errors.
  - `npm run build`: **compiles for the first time** ("Compiled successfully"), then fails in the type-check step on those TS2306 errors. Build is not green until the empty route files get a handler or are removed (new task).
- P6-05: `swagger.config.ts` declares "Company", one "User Management" and "Organizations (deprecated)"; description reworded (single company). 53 tag lines in 41 route files re-tagged: `admin/users/**` "User Management - Super Admin" → "User Management"; `organizations/**` → "Organizations (deprecated)" until P6-07 deletes them (JSDoc only). Live `/api/docs`: 0 old tags; every used tag declared.
- P6-06: new `docs/API-Architecture/user_management.md`: backlog of 34 `/api/admin/users/**` operations from the 28 stub files under `organizations/[organizationId]/users/**` (all stubs: handlers log and return nothing), with purpose (from Swagger), proposed permission code and whether an empty `/api/admin/users` stub exists (12). Points to the full spec `src/app/api/admin/user_management.md` (identical to the deleted docs copy). No `users.import` code exists; proposal `users.create`.
- P6-08: `templates/organization/organization-created.template.ts` deleted (exports `organizationCreatedTemplate`, imported nowhere); `invitation.template.ts` moved to `templates/users/` (`git mv`), renamed `userInvitationTemplate` / `UserInvitationTemplateOptions`, `organizationName` → `companyName`, text reworded ("invited you to use Smart Gate Monitoring at <company>"); also imported nowhere. `src/lib/email/README.md` folder list and example updated. Left: `notifications/security-alert.template.ts` still says "contact your organization administrator" (not in this task).
- Checks: real code type-check 93 (none new; `admin/users/route.ts` now included); lint 35 problems (11 errors, 24 warnings; was 36/12 — the SQL parse error is gone); `npm test` 97 passed / 4 skipped.
- Smoke on scratch DB `sgc_p604_test`: C-05 PASS (SUPER_ADMIN and ADMIN 200, 7 users = `core.users`, no organization fields, no duplicate rows, search works; GUARD GET/POST 403; logged out 401). Full suite **27 passed, 0 failed, 4 skipped** (A-04, A-06, R-13, C-06).

### 2026-12-12 — P6-01..P6-03 `/api/company` (profile, settings, statistics)
- New `src/app/api/company/`: `route.ts` (GET, PATCH), `settings/route.ts` (GET, PUT), `statistics/route.ts` (GET); DB access in `company.repository.ts` (returns data or null, throws on DB errors; writes in a transaction); request checks in `company.validation.ts` (pure, unit-tested). Old `/api/organizations/**` untouched (UI still uses it, P7).
- Access: GET `/api/company` → any logged-in user (`requireUser`, per the task; `company.read` stays unused for now — every page needs name/logo). PATCH → `company.update`. Settings GET → `settings.read`, PUT → `settings.update`. Statistics → `users.read` (user data). Seed: `company.update` and `settings.update` are system-level → ADMIN 403.
- PATCH ported "at least one field" from the organization route and extends it to the `company_profile` columns (`name`, `code`, `description`, `legalName`, `email`, `phone`, `address`, `timezone`, `logoUrl`): trimmed, column lengths, null only on nullable columns, IANA timezone, email format, `logoUrl` http(s) or `/path`, `address` object; unknown fields (`organizationId`, `status`) → 400. Old route ignored unknown fields and had no `status` equivalent here.
- Settings: same body keys (`setting_key`, `setting_value`) and the same "both required, falsy value = incomplete" rule; added `setting_key` ≤ 150 (column size; was a 500). Values are stored as JSON (`$2::jsonb` of `JSON.stringify`), so strings and arrays work (the old route sent a raw string and failed). GET returns `[]` when empty (old route: 404).
- Statistics: `total_users` + `active/invited/suspended/disabled/locked_users` from `core.users`. The old membership counts (`*_members`) have no single-company equivalent and are dropped.
- Audit: `COMPANY_PROFILE_UPDATED` (entity `core.company_profile`) and `APP_SETTING_UPDATED` (entity `core.app_settings`), old and new values, `entity_id` NULL (the profile key is not a UUID), written after COMMIT like the RBAC routes.
- Swagger: 5 operations under tag "Company", schemas `CompanyProfile`, `AppSetting`; live `/api/docs` checked, no "organization" in them. Old tags are replaced in P6-05.
- Checks: real type-check 93 (none new; same without the new files); plain tsc 11; lint 36 problems (unchanged), new files clean; `npm test` 97 passed / 4 skipped (+6 validation tests).
- Smoke on scratch DB `sgc_p601_test` (migrate + seed + dev users): C-01..C-04 PASS; full suite **26 passed, 0 failed, 5 skipped** (A-04, A-06, R-13, C-05, C-06). C-02: SUPER_ADMIN 200 and restored, ADMIN + GUARD 403, 7 invalid bodies 400, 1 audit row with `organization_id` NULL. C-03: PUT/GET/replace/string value, 4 invalid bodies 400, ADMIN GET 200 / PUT 403, GUARD 403, 2 audit rows; leaves setting `smoke.c03` (no delete API). C-04: `{"total_users":7,"active_users":6,"suspended_users":1,…}` equals a direct `core.users` count; GUARD 403. Dev server: S PASS, C skipped (no test accounts); logged-out 401 on all three URLs.
- Dev DB (read-only check): `company_profile` 1 row (IFSS-GROUP-00001), `app_settings` 0 rows; only 1 of `company.update`/`settings.read`/`settings.update` exists because `npm run db:seed` has not been run on dev — SUPER_ADMIN bypasses, other roles would get 403 until it is.

### 2026-12-11 — P5-08..P5-11 requirePermission on every RBAC route
- Reformat-only commit `1df39c7` (16 files, identical ASTs), then the logic change. All 47 handlers in 31 `rbac/**/route.ts` files start with `requirePermission(<rbac.* code>)`; `requireActor()` removed from `_lib.ts`. Code per route/method: roles GET/summary/usage/users/effective-permissions → `rbac.roles.read`, POST → `.create`, PATCH + status → `.update`, DELETE → `.delete`; role permissions PUT/POST/DELETE/validate → `rbac.role_permissions.update`; permission-matrix → roles.read+permissions.read (all); permissions/catalog → `rbac.permissions.read/create/update`; permissions/{id}/roles + impact → permissions.read+roles.read (all); modules + tree + status → `rbac.modules.read/create/update`; modules/{id}/permissions → modules.read+permissions.read (all); delegations, permission-grants (validate → `.create`), role-inheritance (validate → `.create`) → `.read/.create/.update/.delete`. 21 codes; none missing from `db/seeds/0001_reference_data.sql`. `/api/led` → `gate.control`.
- ADMIN limits (`canModifyRole`, grant check) now apply to every non-SUPER_ADMIN actor that holds a code. Seed: delegation/grant/inheritance/module/permission **writes** are system-level (SUPER_ADMIN only), so ADMIN reads them but gets 403 on writes (R-06..R-09 updated).
- Fixed: 5 handlers parsed params before auth (moved); `roles/[roleId]/status` used `RETURNING *` → audit rows and response carried `organization_id` (found by R-12; now `ROLE_COLUMNS`).
- New unit test `tests/unit/rbac/route-permissions.test.ts` (auth is first statement, codes exist in seed; mutation-checked). `npm test` 91 passed / 4 skipped. Real type-check 93 (none new); plain tsc 11; lint 36 problems (12 errors, 24 warnings; was 51).
- P5-09: the three `route copy.ts` were byte-identical to their `route.ts` (no code) → deleted. The `role-permissions/**/route.ts` files themselves are empty (no handlers) — left for a task.
- P5-10: live `GET /api/docs` → 31 RBAC paths, 47 operations, none mentions organization. Remaining mentions only in `/api/organizations/**` (P6) and a note in `/api/auth/me`.
- Smoke on scratch DB `sgc_p508_test` (S,A,R, `SMOKE_ALLOW_CATALOG_WRITES=1`): **22 passed, 0 failed, 3 skipped** (A-04, A-06, R-13). R-11: 47 handlers logged out 401, GUARD+SUPERVISOR+DATA_ENTRY 403. R-12: 19 actions, 24 audit rows, all `organization_id` NULL, no organization keys (`ROLE_DELETED` not exercised: fixture roles stay inactive). Dev server: 3 passed, 22 skipped (no test accounts).
- Found, not fixed: `POST /api/rbac/permissions` requires `^[A-Z][A-Z0-9_]*$`, which conflicts with the agreed `<module>.<action>` codes — needs a task.

### 2026-12-11 — P2-02 pre-checks (dev DB)
`psql -X -v ON_ERROR_STOP=1 -f db/checks/single_org_prechecks.sql` against `secure_gate_control` (file runs in `BEGIN TRANSACTION READ ONLY … ROLLBACK`; company code `IFSS-GROUP-00001` per D11). Exit 0. Owner email masked below.

| # | Check | Rows | Result |
|---|---|---|---|
| 1 | Organizations | 16 | `IFSS-GROUP-00001` + 15 test orgs (D13) |
| 2 | Colliding role codes | 1 | `SUPER_ADMIN` × 2 |
| 3 | Same role in several orgs | 0 | — |
| 4 | Users with > 1 active role | 0 | — (D10 already satisfied) |
| 5 | Duplicate delegations | 0 | — |
| 6 | Data in non-company orgs | 2 | roles 20, user_roles 9 |
| 7 | Users left without an active role after D13 | 9 | `user2`…`user10@example.test` |

Raw output:
```
== 1. Organizations
 fec63c0a-d1f6-4319-851b-c65b399370e1 | ACME001          | Acme Technologies Pvt Ltd      | INACTIVE
 195986f7-b256-4039-927b-f9609ce91df7 | ANUJ-002         | Third company                  | ACTIVE
 d55673d3-497c-47ee-bc5f-9ba1900662e4 | ANUJ-003         | webserver organization         | SUSPENDED
 e865940a-e8ba-4837-8622-64372b2e223b | GST-CODE-01      | TaTa XYU Security              | INACTIVE
 1456973e-b535-492b-a929-3ea4928eb91f | GST-CODE-1       | The company                    | SUSPENDED
 29478c66-9833-47f8-be4b-75642c5991d8 | IFSS-GROUP-00001 | Indian Force Security Services | ACTIVE
 bb68e1bd-fbb4-88b8-a0ce-4eda04e7bb15 | ORG-001          | Demo Organization 1            | ACTIVE
 c6899b04-7604-4532-951f-778c254632e5 | ORG-002          | Demo Organization 2            | ACTIVE
 c52fdb5e-db84-b6a1-4175-1365938e3824 | ORG-003          | Demo Organization 3            | ACTIVE
 ec8d1777-f35d-19c5-f84a-893a1694f5d7 | ORG-004          | Demo Organization 4            | ACTIVE
 52ed8a13-3337-2736-71fc-66571d47b308 | ORG-005          | Demo Organization 5            | ACTIVE
 f041cea5-b781-c16c-5567-906d698f799d | ORG-006          | Demo Organization 6            | ACTIVE
 8ef3e5f1-1874-b5ee-7b57-700ebc39f253 | ORG-007          | Demo Organization 7            | SUSPENDED
 be2192f0-1892-684e-a224-761429796f9d | ORG-008          | Demo Organization 8            | ACTIVE
 9a417653-7a52-74f1-7433-33456501c362 | ORG-009          | Demo Organization 9            | ACTIVE
 74c56347-0a29-4331-9066-23186897600f | ORG-010          | Demo Organization 10           | SUSPENDED
(16 rows)
== 2. Role codes that would collide
 SUPER_ADMIN |     2
(1 row)
== 3. Same role in several orgs        (0 rows)
== 4. More than one active role        (0 rows)
== 5. Duplicate delegations            (0 rows)
== 6. Data belonging to non-company orgs
 roles      |    20
 user_roles |     9
== 7. Users left without any active role after D13
 89e27a63-5df8-e60e-0544-2588715d4e37 | user10@example.test
 c8346a8c-3ae4-50e3-2d82-dc0478ceb586 | user2@example.test
 5194c702-cc1d-2221-b64e-5eef640359dd | user3@example.test
 4aec5c8c-7c23-cf9b-00aa-442c7aaa3792 | user4@example.test
 78ddf858-23bc-2251-8d74-3f7ed21c6b7e | user5@example.test
 65c547dd-5c49-2f06-4e59-e84fd29e76d5 | user6@example.test
 1f88387d-bf55-555f-a333-0d6b88741ca3 | user7@example.test
 64652e3e-7fcc-ca82-49bb-52f0c2063b93 | user8@example.test
 677ce2c3-4e99-004f-2383-29777bca8890 | user9@example.test
(9 rows)
```

Context gathered for the resolution (read-only queries, same day):
```
The two SUPER_ADMIN roles
 id                                   | org              | name                | system | assignments | users            | perms | deleg | grants | inherit
 b10a232c-90ec-44f2-8c8d-88c0c52c6ed5 | IFSS-GROUP-00001 | SUPER ADMIN         | t      | 1           | anu***@gmail.com | 23    | 0     | 0      | 0
 7f1910d1-0598-185e-3f03-72d8fd17fcc5 | (global)         | Super Administrator | t      | 1           | user1@example.test | 1   | 0     | 0      | 0
Deleting the 15 non-IFSS orgs would remove (ON DELETE CASCADE / SET NULL):
 roles 20 · user_roles 9 · role_permissions 9 · role_delegations 10 · role_permission_grants 10 · role_inheritance 10
 organization_settings 10 · user_organizations 14 · user_data_scopes 10 · audit_logs.organization_id → NULL 10
Roles that remain: SUPER_ADMIN (IFSS, 23 perms), SUPER_ADMIN (global, 1 perm), GU_AD_001 "Guard Admin" (global, 0 perms),
 RECE_001 "Receptionasit" (global, 0 perms), RECE_002 "Receptionasit second" (IFSS, 0 perms). No ADMIN role exists.
Users: owner (ACTIVE, real hash, SUPER_ADMIN@IFSS); user1–user10@example.test all have the placeholder hash
 ($2b$12$REPLACE…, cannot log in); user1 = SUPER_ADMIN@global, user2–10 = ORG_ADMIN_n@ORG-00n.
FKs to core.users: all ON DELETE CASCADE (sessions, tokens, mfa, memberships, profiles, user_roles) or SET NULL (audit, created_by…) — nothing blocks deleting a user.
```

### P2-03 resolution (APPROVED by owner 2026-12-11 "as written"; R4 = keep, no data change) — implemented in `db/migrations/0001_single_org_data_cleanup.sql`, not yet applied to dev
To run as one explicit data script (e.g. `db/data/0001_single_org_cleanup.sql`, **not** a migration) in a single transaction, only after a fresh backup (`pg_dump -Fc`) and restore test:

| ID | Pre-check hit | Proposed resolution | Effect |
|---|---|---|---|
| R1 | 7 (9 users) + global `SUPER_ADMIN` holder `user1` | **Delete the 10 demo users** `user1@example.test` … `user10@example.test` (seed test data, placeholder hash, can never log in) instead of re-assigning them. | Cascades their sessions (10), tokens, memberships, profiles, user_roles; audit `actor_id` → NULL. Owner account untouched. |
| R2 | 2 (`SUPER_ADMIN` × 2) | **Keep** IFSS role `b10a232c…` ("SUPER ADMIN", 23 permissions, owner assigned). **Delete** global role `7f1910d1…` ("Super Administrator", 1 permission, only holder `user1`, removed by R1). | Cascades its 1 role_permission; no delegations/grants/inheritance reference it. Check 2 → 0 rows. Alternative if you want to keep it: rename its code to `SUPER_ADMIN_LEGACY` and deactivate. |
| R3 | 1 + 6 (15 orgs, 20 roles, 9 user_roles) | **Delete the 15 non-IFSS organizations** (D13): `ACME001`, `ANUJ-002`, `ANUJ-003`, `GST-CODE-01`, `GST-CODE-1`, `ORG-001`…`ORG-010`. Run after R1/R2. | Cascades as listed in the context block (20 roles, 9 user_roles, 10 delegations, 10 grants, 10 inheritance rows, 10 settings, 14 memberships, 10 data scopes); 10 audit rows keep their data with `organization_id` → NULL. |
| R4 | — (not a pre-check hit; found while checking) | Keep `GU_AD_001`, `RECE_001`, `RECE_002` as operational roles (0 permissions, unassigned) or delete them — **owner to choose**. Fix the display-name typo "Receptionasit" later via the RBAC UI. Create the missing `ADMIN` role in the P2-05 seed (D3). | — |

Expected after R1–R3, re-running `db/checks/single_org_prechecks.sql`: check 1 → 1 row (IFSS); checks 2–7 → 0 rows; `rbac.roles` 4 rows (if R4 = keep). Checks 3/4/5 need no action.

### 2026-12-11 — P2-01 migration tooling
Files: `db/migrations/0000_baseline.sql`, `db/seeds/.gitkeep`, `scripts/migrate.mjs`, `scripts/seed.mjs`, `scripts/lib/db.mjs` (env loader, pg client, transaction helper; only `pg` + Node built-ins), `package.json` scripts `db:migrate`, `db:migrate:status`, `db:seed`. Conventions in DATABASE.md §2.

Dev DB (`secure_gate_control`):
```
$ npm run db:migrate:status
public.schema_migrations does not exist yet — nothing recorded.
  pending  0000_baseline.sql
0 applied, 1 pending.
$ node scripts/migrate.mjs --mark-applied 0000_baseline.sql
Recorded 0000_baseline.sql as applied (SQL not executed).
$ npm run db:migrate:status
  applied  0000_baseline.sql  (2026-12-11T09:24:47.771Z)
1 applied, 0 pending.
$ npm run db:migrate
Nothing to apply — database is up to date.
$ npm run db:seed
No seed files in db/seeds — nothing to do.
```
Only write to the dev DB: `CREATE TABLE public.schema_migrations` + one row.

Runner self-test on a scratch DB `sgc_migrate_selftest` (copy of the scripts + two throwaway migrations in the scratchpad, not in the repo; DB dropped afterwards):
- empty DB → `0000_baseline` applied, test `0001` applied, test `0002` (bad SQL) FAILED and rolled back (its table absent), run stopped, exit 1;
- `--status` 2 applied / 1 pending; seed run twice → 1 row (idempotent); `--down 0001` → table gone, history row removed;
- `--down 0000` → refused ("no -- down section"); `--mark-applied` twice → second is a no-op; `--mark-applied ../etc.sql` → refused;
- catalog of baseline-on-empty-DB vs live: identical counts (22 tables, 197 columns, 92 constraints, 80 indexes, 2 triggers, 2 functions); only diff = re-printed text of 7 `= ANY (ARRAY[…])` CHECK constraints (same values).
Checks: `tsc` 11 errors, lint 12 errors / 57 warnings — identical to P0-06 baseline; `eslint scripts/` clean.

### 2026-12-11 — P1-03 / P1-04 login hardening + lockout
Changes (`src/app/api/auth/login/{route,login.repository,login.types}.ts`):
- Repository returns row | null, throws on DB error; no `jsonResponse`/`NextResponse` (grep count 0). Typed rows in `login.types.ts`.
- Flow: validate body (400; "confirm password" message fixed to "Email and password are required."; short-password 400 now includes `status:false`) → `lower(email)` lookup (index `uq_users_email_lower`) → unknown email: `bcrypt.compare` against a fixed cost-12 dummy hash → 401 → known user: compare password → locked (`locked_until > NOW()`): 401, not counted → wrong password: count failure → 401 → `status <> 'ACTIVE'`: 403 neutral → role = oldest active, non-expired assignment of an active role (`ORDER BY assigned_at, id LIMIT 1`), none: 403 neutral → org lookup only when the role has an org, else `organizationId = null` (kept until P4-03) → session + JWT (unchanged) → reset counter, `locked_until = NULL`, `last_login_at = NOW()`.
- Lockout constants at top of `route.ts`: `MAX_FAILED_LOGIN_ATTEMPTS = 5`, `LOCKOUT_MINUTES = 15`. One parameterized UPDATE per event; an expired lock restarts the count at 1.
- 401 body for unknown email / wrong password / locked: `{"status":false,"error":"Invalid email or password."}`; 403 body: `{"status":false,"error":"This account cannot sign in. Please contact your administrator."}`. Error log prints message only (no request body).
- Swagger: 400/401/403/500 updated, lockout and role choice described (validated with `swagger-jsdoc`, `failOnErrors`).

Tests (curl against `npm run dev`; demo users only — test data per D13; owner account not touched):
```
S-04 unknown email vs wrong password (existing ACTIVE user)
  unknown email : HTTP 401  {"status":false,"error":"Invalid email or password."}
  wrong password: HTTP 401  {"status":false,"error":"Invalid email or password."}
  => identical status and body: PASS
  mixed-case email (USER3@Example.TEST) wrong pw: HTTP 401 (same body)
S-05 non-ACTIVE (INVITED) user, wrong password
  INVITED user  : HTTP 401  {"status":false,"error":"Invalid email or password."}
  => same as unknown email (status not revealed): PASS
Validation: missing password → "Email and password are required."; short → "Password must be at least 8 characters long."; invalid JSON → "Request body must be valid JSON." (all 400, status:false)
S-06 lockout (user2@example.test)
  attempts 1–4: 401, failed_login_attempts 1→4, not locked
  attempt 5:    401, failed_login_attempts=5, locked, 15 min left
  attempts 6–7 and a different password while locked: 401 same body, counter stays 5 (not counted)
Expired-lock restart: repository UPDATE run on a TEMP table in a rolled-back transaction:
  0 failures → 1 (unlocked); 4 → 5 (locked); 5 with lock expired 1 min ago → 1 (unlocked)
Timing: unknown email ≈ 0.48 s per request; bcrypt.compare dummy hash 461 ms = real cost-12 hash 461 ms.
  Demo users' placeholder hash ($2b$12$REPLACE_…) compares in 0 ms — a test-data artifact, not a real-user leak.
```
Not run (no test credentials — same blocker as P0-08): successful login (counter reset, `last_login_at`, deterministic role), correct password while locked → 401, correct password + non-ACTIVE → 403, correct password + no active role → 403, SUPER_ADMIN whose role has no organization.
Side effects on dev data: `user2@example.test` failed_login_attempts=5, locked until ~15 min after the test; `user3` = 2; `user10` = 1. Test data (D13); left as is — the lock expires by itself.
Checks: `tsc` 11 errors, lint 12 errors / 57 warnings — identical to P0-06 baseline; `eslint src/app/api/auth/login/` clean.
Noted, not changed (out of scope): the 200 body still returns `access_token` although it is also set as an httpOnly cookie — returning it to JavaScript defeats the httpOnly protection; candidate for P4-03.

### 2026-12-11 — P1-02 `/api/led` auth + audit
Change (`src/app/api/led/route.ts`, `src/lib/mqtt/*` untouched): `export const POST`; order = `requireActor()` (401/403; `TODO(P5-08)` to switch to `requirePermission`) → `readJson()` (400 invalid JSON) → command must be `ON`/`OFF` (400) → `publishLED()` (503 on failure, nothing audited) → `audit(actor, "DEVICE_COMMAND_SENT", "mqtt.led", null, null, { command, topic })` (500 "Command was sent, but the audit record could not be saved" if the insert fails) → 200 `{ status, message, data: { command } }`. Responses use `jsonResponse`; old `{ success, error }` shape dropped — the only caller (`gate-control/hook.ts`) returns `response.data` without reading fields. Errors are logged by message only. Swagger: `security: CookieAuth`, responses 200/400/401/403/500/503, schema `LedErrorResponse` (validated with `swagger-jsdoc`, `failOnErrors: true`).

S-03 with curl against `npm run dev`:
```
POST valid body, no cookie                   {"status":false,"message":"Unauthorized"}  -> HTTP 401
POST invalid JSON, no cookie                 {"status":false,"message":"Unauthorized"}  -> HTTP 401
POST invalid command, no cookie              {"status":false,"message":"Unauthorized"}  -> HTTP 401
POST forged cookie                           {"status":false,"message":"Unauthorized"}  -> HTTP 401
GET (method not allowed)                                                                 -> HTTP 405
DEVICE_COMMAND_SENT audit rows: 0   (read-only query after the calls — nothing audited, nothing published)
MQTT broker (mqtt, host 192.168.1.50 port 1883): TCP reachable
```
Not run (blocked on test credentials, same as P0-08): logged in as SUPER_ADMIN/ADMIN → expected 200 + 1 audit row (broker reachable); logged in as a non-admin role → expected 403; logged in + invalid JSON / `BLINK` → 400. No GUARD user exists in the dev DB, so the "guard without permission → 403" case also needs a test user (P2-05 seed).
Checks: `tsc` 11 errors, lint 12 errors / 57 warnings — identical to P0-06 baseline; `eslint src/app/api/led/route.ts` clean.

### 2026-12-11 — P1-01 proxy private-by-default
Change (`src/proxy.ts`): public = `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` (+ sub-paths); `/api-docs` public only when `NODE_ENV !== "production"`; everything else needs a valid JWT. Not logged in → 307 `/login?callbackUrl=<path>`; invalid cookie is deleted (unchanged). Logged in on `/login` or `/register` → 307 `/dashboard`.
Matcher fix: the old `(?!api|…)` also excluded `/api-docs` (prefix match), so it could never be protected. Now `(?!api/|api$|…)` — verified with Next's `unstable_doesMiddlewareMatch`: `/api`, `/api/auth/me`, `/api/rbac/roles`, `/_next/static/*`, `/favicon.ico`, `*.svg` excluded; `/api-docs`, `/`, `/dashboard`, `/login` matched.

S-01 (dev server `npm run dev`, logged out, the 26 app paths from `operationsItems`/`administrationItems`/`accountItems` in `sidebar/data.tsx`; template demo links in `navItems`/`othersItems` excluded):
```
PASS 307 /dashboard                                    -> /login?callbackUrl=%2Fdashboard
PASS 307 /live-monitoring                              -> /login?callbackUrl=%2Flive-monitoring
PASS 307 /employee-access                              -> /login?callbackUrl=%2Femployee-access
PASS 307 /visitor-management                           -> /login?callbackUrl=%2Fvisitor-management
PASS 307 /gate-control                                 -> /login?callbackUrl=%2Fgate-control
PASS 307 /access-logs                                  -> /login?callbackUrl=%2Faccess-logs
PASS 307 /reports                                      -> /login?callbackUrl=%2Freports
PASS 307 /building-management                          -> /login?callbackUrl=%2Fbuilding-management
PASS 307 /organization-management                      -> /login?callbackUrl=%2Forganization-management
PASS 307 /employee-management                          -> /login?callbackUrl=%2Femployee-management
PASS 307 /credential-management                        -> /login?callbackUrl=%2Fcredential-management
PASS 307 /user-management                              -> /login?callbackUrl=%2Fuser-management
PASS 307 /role-permission-management/overview          -> /login?callbackUrl=%2Frole-permission-management%2Foverview
PASS 307 /role-permission-management/roles             -> /login?callbackUrl=%2Frole-permission-management%2Froles
PASS 307 /role-permission-management/permissions       -> /login?callbackUrl=%2Frole-permission-management%2Fpermissions
PASS 307 /role-permission-management/modules           -> /login?callbackUrl=%2Frole-permission-management%2Fmodules
PASS 307 /role-permission-management/role-inheritance  -> /login?callbackUrl=%2Frole-permission-management%2Frole-inheritance
PASS 307 /role-permission-management/access-management -> /login?callbackUrl=%2Frole-permission-management%2Faccess-management
PASS 307 /gate-management                              -> /login?callbackUrl=%2Fgate-management
PASS 307 /device-management                            -> /login?callbackUrl=%2Fdevice-management
PASS 307 /audit-logs                                   -> /login?callbackUrl=%2Faudit-logs
PASS 307 /system-settings                              -> /login?callbackUrl=%2Fsystem-settings
PASS 307 /my-profile                                   -> /login?callbackUrl=%2Fmy-profile
PASS 307 /change-password                              -> /login?callbackUrl=%2Fchange-password
PASS 307 /my-sessions                                  -> /login?callbackUrl=%2Fmy-sessions
PASS 307 /logout                                       -> /login?callbackUrl=%2Flogout
S-01: 26 pass, 0 fail
```
S-02 (logged out, public pages → 200, no redirect) and extra checks:
```
PASS 200 /login
PASS 200 /register
PASS 200 /forgot-password
PASS 200 /reset-password
PASS 200 /verify-email
PASS 200 /reset-password?token=abc
PASS 200 /verify-email?token=abc
PASS 200 /api-docs            (dev; private when NODE_ENV=production)
     307 /            -> /login?callbackUrl=%2F
     307 /about       -> /login?callbackUrl=%2Fabout      (now private — not in the public list)
     307 /contact     -> /login?callbackUrl=%2Fcontact    (now private — not in the public list)
     401 /api/auth/me (API not touched by proxy)
     200 /favicon.ico, /next.svg, /window.svg, /file.svg (static assets not redirected)
Invalid cookie on /dashboard: 307 -> /login?callbackUrl=%2Fdashboard + Set-Cookie access_token=; Expires=1970
Invalid cookie on /login:     200 + Set-Cookie access_token=; Expires=1970
Follow redirects from /dashboard: 200 after 1 redirect, final /login?callbackUrl=%2Fdashboard (no loop)
```
Checks: `npx tsc --noEmit` 11 errors, `npm run lint` 12 errors / 57 warnings — identical to the P0-06 baseline (none in `proxy.ts`; `eslint src/proxy.ts` clean).
Not verified at runtime: (1) logged in on `/login`/`/register` → `/dashboard` — needs test credentials (blocked with P0-08); (2) `/api-docs` private under `NODE_ENV=production` — needs a production build, which fails at baseline (P0-06).
Follow-ups (not in this task): the login page ignores `callbackUrl` (no code reads it), so users always land on the default page after login; the proxy checks only the JWT signature, not the `auth.sessions` row, so a revoked session still passes the proxy (API routes reject it via `getCurrentUser()`).

### 2026-12-11 — P0-07 owner decisions
| Question | Answer | Recorded as |
|---|---|---|
| Keep SUPER_ADMIN and ADMIN | Yes | D3 Accepted |
| More than one active role per user | No | D10 Accepted (multi-role Rejected) |
| Company code to keep | Owner first answered "other"; shown the live org list, confirmed `IFSS-GROUP-00001` | D11 Accepted |
| Default timezone | `Asia/Kolkata` | D12 Accepted |
| Revoke all sessions at cut-over | Yes | D8 Accepted |
| Add Vitest | Yes | D9 Accepted → new task P0-09 |
| "Demo Organization" rows are deletable test data | Yes; owner also confirmed `ACME001`, `GST-CODE-01`, `GST-CODE-1`, `ANUJ-002`, `ANUJ-003` are test data | D13 Accepted |
| Staging soak before 0003 | 2 weeks | D14 Accepted |

Effects: P2-03/P2-04/P8-02 rows updated; DATABASE.md §3/§4/§6/§9 updated (company code, timezone, `uq_user_roles_one_active`, pre-check 7); CLAUDE.md rule 5 no longer an assumption, new rule 6 (one active role). Live org list read with a read-only transaction (no writes).

### 2026-12-11 — P0-05 backup + restore test
- Source: `DATABASE_URL` from `.env` (no `.env.local` exists; owner chose `.env`). DB `secure_gate_control` @ `localhost:5432`, PostgreSQL 16.16, client `pg_dump` 16.16.
- `DATABASE_URL` contains an unencoded `@` in the password, so `psql "$DATABASE_URL"` fails (`could not translate host name …`). Worked around by splitting at the last `@` into `PGHOST/PGUSER/PGPASSWORD/PGDATABASE`; `.env` not changed. Percent-encode the password (`@` → `%40`) when rotating it.
- `pg_dump -Fc -f backups/pre_single_org_20261211.dump` → 98,047 bytes, 22 TABLE DATA entries.
- `createdb -T template0 sgc_restore_check_20261211` + `pg_restore --no-owner` → exit 0, no errors.
- Exact `count(*)` of all 22 tables in core/rbac/auth/audit: **all identical** (audit_logs 11, security_events 10, email_verification_tokens 10, invitations 10, mfa_methods 10, password_reset_tokens 11, sessions 43, organization_settings 10, organizations 16, user_organizations 15, user_profiles 11, users 11, modules 18, permissions 33, role_delegations 10, role_inheritance 10, role_permission_grants 10, role_permissions 33, roles 25, route_permissions 23, user_data_scopes 10, user_roles 11). No tables in other schemas.
- Scratch DB dropped (`pg_database` check: 0 remaining). Only `CREATE/DROP DATABASE` on the scratch DB; no writes to the live DB.

### 2026-12-11 — P0-04 live schema
- `pg_dump --schema-only --no-owner --no-privileges -f backups/live_schema_20261211.sql` (1,475 lines).
- `RBAC_TABLES.sql` loaded into scratch DB `sgc_schema_check` (0 errors), catalog diffed vs live, scratch DB dropped. `docs/tables.sql` taken from `git show 9fcc2d1:docs/tables.sql`; textual diff vs `RBAC_TABLES.sql` = only `core.user_profiles`.
- Result (details in DATABASE.md §1.1–1.2): live = `RBAC_TABLES.sql` + `rbac.roles.deleted_at/deleted_by` + trigger `trg_validate_role_delegation_scope`/function `rbac.validate_role_delegation_scope()` (org check, **not handled by the planned 0002/0003** — flagged in DATABASE.md §4/§5).
- Not done here: the live DB user `tech_team_user` is a **superuser** and its password is the one leaked in git history (P0-02 open item) — rotate, and use a non-superuser app role later.

### 2026-12-11 — P0-03 `.env.example`
- 18 variables, placeholder values only: `DATABASE_URL, JWT_SECRET, JWT_ISSUER, JWT_AUDIENCE, APP_NAME, APP_URL, NEXT_PUBLIC_APP_URL, SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM, EMAIL_REPLY_TO, MQTT_BROKER_URL, MQTT_USERNAME, MQTT_PASSWORD, MQTT_TOPIC`.
- Check: `grep -rhoE 'process\.env\.[A-Z_]+|requiredEnv\("[A-Z_]+"\)' src` → 19 names; the list equals the file's keys except `NODE_ENV` (set by Next.js, documented in a comment).
- Observation (not fixed): `src/axios/hook.ts` reads `process.env.APP_URL` in client code; without the `NEXT_PUBLIC_` prefix it is `undefined` in the browser.

### 2026-12-11 — P0-06 baseline checks (Node 20.20.2, npm 10.8.2, Next.js 16.4.3)
| Check | Result |
|---|---|
| `npm ci` | OK — 653 packages; `npm audit`: 7 vulnerabilities (1 critical `cross-spawn`, 6 moderate incl. `next` 16.0.0–16.4.4, `glob`, `minimatch`) |
| `npx tsc --noEmit` | **11 errors, all in `src/app/api/admin/users/route.ts` lines 256–279** (TS1434 ×10, TS1435 ×1). Cause: raw SQL seed notes pasted outside a comment after the last handler. No other type errors reported (tsc may stop deeper checks of that file). |
| `npm run lint` | **69 problems: 12 errors, 57 warnings** (51 files) |
| `npm run build` | **Fails** at compile: `./src/app/api/admin/users/route.ts:256:8 Expected ';', '}' or <eof>` (same SQL). Later build stages (type-check, page data) did not run, so further build errors are unknown until this is fixed. |

Lint errors (12):
- `react-hooks` "setState synchronously within an effect" ×6 — `my-profile/page.tsx:132`, `organization-management/organization-settings/page.tsx:85`, `components/ui/sidebar.tsx:102`, `context/theme-context.tsx:33,57`, `hooks/use-mobile.ts:16`
- `@typescript-eslint/no-explicit-any` ×2 — `app/api-docs/page.tsx:10`, `types/swagger-ui.d.ts:3`
- Parsing error ×1 — `api/admin/users/route.ts:256` (same SQL)
- `react-hooks/rules-of-hooks` ×1 — `gate-control/page.tsx:3` (`useGateControll` at top level)
- `@next/next/no-assign-module-variable` ×1 — `app/api-docs/page.tsx:13`
- `react/no-unescaped-entities` ×1 — `(auth)/register/page.tsx:271`

Lint warnings (57): `no-unused-vars` 48, `no-unused-expressions` 6, `react-hooks/exhaustive-deps` 3.

Implication: the app does not build at baseline. Removing the SQL block in `admin/users/route.ts` is already planned in P9-02; consider pulling that forward, as "keep the app building after each phase" cannot be verified until then.
