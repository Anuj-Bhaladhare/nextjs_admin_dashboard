# TASKS — Single-organization conversion

Synchronized with `docs/PLAN.md` (same phase numbers). Status values: **Pending · In progress · Blocked · Done**.
Rule: tick `[x]` and set Done only after the acceptance check has actually been run; add evidence (commit, command output, screenshot) in the Notes column or below the table.

## P0 — Baseline & safety

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [x] | P0-01 | Init git, baseline commit, `.gitignore` for `.env*`, `*.tsbuildinfo`, `backups/` | — | `git log` shows baseline; `git status` clean | Done (2026-12-11, see Notes) |
| [ ] | P0-02 | Rotate MQTT credentials from `src/lib/mqtt/password.txt`, move to `.env.local`, delete file | P0-01 | File gone; broker rejects old credentials; app connects with new | Pending |
| [x] | P0-03 | Create `.env.example` (all 18 vars listed in PLAN P0-3) | P0-01 | Every `process.env.X`/`requiredEnv("X")` in `src` appears in the file | Done (2026-12-11, see Notes) |
| [ ] | P0-04 | Dump live schema, diff vs `docs/tables.sql` & `RBAC_TABLES.sql`, record in DATABASE.md §1 | — | Diff summary committed | Pending |
| [ ] | P0-05 | Full DB backup + restore test | — | Scratch DB restored, row counts match | Pending |
| [x] | P0-06 | Record baseline `tsc`/lint/build results | P0-01 | Error counts written in Notes | Done (2026-12-11, see Notes) |
| [ ] | P0-07 | Owner decisions: D3 roles, multi-role users, company code, timezone, session revoke (D8), Vitest (D9) | — | Answers recorded in ARCHITECTURE.md §6 | Pending |
| [ ] | P0-08 | Capture regression responses (login per role, `/api/auth/me`, RBAC lists, org settings) | P0-05 | JSON files stored under `docs/testing/baseline/` | Pending |

## P1 — Security blockers

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P1-01 | `proxy.ts`: private-by-default, explicit public list | P0-01 | Smoke S-01/S-02 pass (all dashboard URLs redirect when logged out) | Pending |
| [ ] | P1-02 | `/api/led`: auth + audit + body validation | P0-01 | S-03: unauthenticated → 401; authorized → 200 + audit row | Pending |
| [ ] | P1-03 | Login hardening: repos return null, password before status, generic 401, deterministic active role | P0-01 | S-04/S-05 pass; no `jsonResponse` import in `login.repository.ts` | Pending |
| [ ] | P1-04 | Failed-login lockout using `failed_login_attempts`/`locked_until` | P1-03 | S-06: N failures → locked; success resets counter | Pending |

## P2 — DB design & tooling

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P2-01 | `db/migrations`, `db/seeds`, `scripts/migrate.mjs`, npm scripts, `0000_baseline.sql` | P0-04 | `npm run db:migrate` on existing DB records baseline, changes nothing | Pending |
| [ ] | P2-02 | Run pre-checks (DATABASE.md §6) on prod copy + dev | P0-05 | Results pasted below | Pending |
| [ ] | P2-03 | Written resolution for each pre-check hit (dup codes, demo orgs, multi-role users) | P2-02, P0-07 | Owner-approved note below | Pending |
| [ ] | P2-04 | Write 0001 + 0002 with down sections | P2-03 | Apply→down→apply succeeds on scratch DB | Pending |
| [ ] | P2-05 | New idempotent seeds (modules, permission codes, system roles) + first-SUPER_ADMIN script | P2-01 | Empty DB → migrate → seed → can log in | Pending |

## P3 — DB expand

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P3-01 | Backup, apply 0001/0002 on dev | P2-04 | `schema_migrations` has both | Pending |
| [ ] | P3-02 | Verify `company_profile` = 1 row, `app_settings` populated | P3-01 | Queries in Notes | Pending |
| [ ] | P3-03 | Regression vs P0-08 with unchanged code | P3-01 | Responses identical | Pending |
| [ ] | P3-04 | Apply on staging / production | P3-03 | Same checks pass per env | Pending |

## P4 — Auth & session

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P4-01 | `jwt.ts`: drop `organizationId`; `userRole` = role code | P3-01 | Unit test: token without org verifies | Pending |
| [ ] | P4-02 | `session.ts`: drop org filter/field; return role code + name | P4-01 | A-01: user with NULL-org role logs in | Pending |
| [ ] | P4-03 | Login route/repo: remove `getOrganizationByOrganizationID` | P4-01, P1-03 | A-02 | Pending |
| [ ] | P4-04 | `/api/auth/me`: remove org field, add optional `company` | P4-02 | A-03 | Pending |
| [ ] | P4-05 | Re-check register/refresh for org assumptions | P4-01 | `tsc` clean; A-04 | Pending |
| [ ] | P4-06 | Remove org fields from `types/auth.ts`, user-dropdown type, `userTypes.ts`, `authSlices.ts` | P4-02 | `tsc` clean | Pending |
| [ ] | P4-07 | `src/lib/auth/authorize.ts` (`requireUser`, `hasPermission`, `requirePermission`) + `requireActor`/`requireRole` delegate, code-based | P4-02 | Unit tests incl. inheritance; A-05 | Pending |
| [ ] | P4-08 | Cut-over: revoke all sessions on deploy | P4-01..07 | A-06: old cookie → redirected to login | Pending |

## P5 — RBAC API

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P5-01 | `rbac/_lib.ts` org removal (actor type, audit, roleVisibleTo, grants query, code checks); write ADMIN visibility rule in ARCHITECTURE.md | P4-07 | Unit tests for `validatePermissionAssignment` | Pending |
| [ ] | P5-02 | `roles/route.ts`, `roles/[roleId]/route.ts` | P5-01 | R-01..R-03 | Pending |
| [ ] | P5-03 | `roles/[roleId]/users`, `roles/[roleId]/delegations`, `roles/permission-matrix` | P5-01 | R-04, R-05 | Pending |
| [ ] | P5-04 | `delegations`, `delegations/[delegationId]` | P5-01 | R-06 | Pending |
| [ ] | P5-05 | `permission-grants`, `permission-grants/[grantId]`, `permission-grants/validate` | P5-01 | R-07, R-08 | Pending |
| [ ] | P5-06 | `role-inheritance`, `role-inheritance/[inheritanceId]`, `role-inheritance/validate` | P5-01 | R-09 | Pending |
| [ ] | P5-07 | `permissions/[permissionId]/roles`, `permissions/[permissionId]/impact` | P5-01 | R-10 | Pending |
| [ ] | P5-08 | Replace `requireActor()` with `requirePermission(code)` across `/api/rbac/**` | P5-02..07, P2-05 | R-11: GUARD gets 403 everywhere | Pending |
| [ ] | P5-09 | Diff & delete `route copy.ts` files in `rbac/role-permissions/**` | — | Files removed; no behaviour change | Pending |
| [ ] | P5-10 | Swagger params updated for all changed RBAC routes | P5-02..07 | `/api-docs` shows no `organizationId` | Pending |
| [ ] | P5-11 | Verify: `grep -rn organization src/app/api/rbac` empty | P5-01..10 | R-12 | Pending |

## P6 — Company & users API

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P6-01 | `GET/PATCH /api/company` | P3-01, P4-07 | C-01, C-02 | Pending |
| [ ] | P6-02 | `GET/PUT /api/company/settings` (port org settings to `app_settings`) | P3-01, P4-07 | C-03 | Pending |
| [ ] | P6-03 | `GET /api/company/statistics` | P3-01 | C-04 | Pending |
| [ ] | P6-04 | `admin/users/users.repository.ts` + types: remove org joins/fields | P4-02 | C-05 | Pending |
| [ ] | P6-05 | Swagger tags: Company + single User Management | P6-01 | `/api-docs` check | Pending |
| [ ] | P6-06 | Move stub specs from `organizations/[id]/users/**` into `/api/admin/users` backlog list | — | List added to `docs/API-Architecture/user_management.md` | Pending |
| [ ] | P6-07 | Delete `src/app/api/organizations/**`, `users/me/organizations` | P7-03 | C-06: endpoints 404; build passes | Pending |
| [ ] | P6-08 | Email templates: delete organization-created, reword invitation | — | No dangling imports | Pending |

## P7 — Frontend

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P7-01 | `apiEndpoints.ts`: `ORGANIZATION` → `COMPANY` | P6-01..03 | `tsc` clean | Pending |
| [ ] | P7-02 | `/system-settings` with Company profile + Settings tabs (reuse org-settings/forms UI) | P7-01 | M-01, M-02 | Pending |
| [ ] | P7-03 | Remove `organization-management/**`, sidebar entry, `en.json` key | P7-02 | M-03 | Pending |
| [ ] | P7-04 | Remove organization Redux slice + store registration; clean `authSlices` | P4-06 | M-04; `tsc` clean | Pending |
| [ ] | P7-05 | RBAC UI: remove org scope/fields from types, mock data, dialogs, panels, pages (12 files, PLAN P7-5) | P5 API shape | M-05, M-06 | Pending |
| [ ] | P7-06 | Header shows company name/logo (optional) | P4-04 | M-07 | Pending |
| [ ] | P7-07 | Verify `grep -rni organization src` (app code) empty | P7-01..06 | M-08 | Pending |

## P8 — DB contract

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P8-01 | Verify live constraint names; finalize 0003; re-run pre-checks; code grep clean | P4–P7 deployed | Reviewed SQL committed; owner sign-off | Pending |
| [ ] | P8-02 | Backup + restore test; apply 0003 on staging; full regression; soak | P8-01 | Regression green after soak | Pending |
| [ ] | P8-03 | Apply 0003 on production | P8-02 | Regression green; tables gone | Pending |

## P9 — Cleanup & docs

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P9-01 | Archive old schema files; delete multi-org demo seed | P8-03 | Only `db/` defines schema | Pending |
| [ ] | P9-02 | Remove SQL/notes from `admin/users/route.ts`, `SUPER_ADMIN.txt` | P2-05 | Files clean | Pending |
| [ ] | P9-03 | Update module/RBAC/API docs + README setup | P8-03 | New-dev setup from README works | Pending |
| [ ] | P9-04 | Fix `AGENTS.md` path, point to CLAUDE.md | — | Done | Pending |
| [ ] | P9-05 | Remove `*.tsbuildinfo` from repo | P0-01 | Not tracked | Pending |

## P10 — Validation & release

| ✓ | ID | Task | Depends | Acceptance | Status |
|---|---|---|---|---|---|
| [ ] | P10-01 | tsc, lint, build, unit, smoke, manual checklist | all | All green, evidence attached | Pending |
| [ ] | P10-02 | Security review (proxy coverage, API auth audit script, secrets, cookies) | all | Report in Notes | Pending |
| [ ] | P10-03 | CHANGELOG release notes + deployment runbook executed | P10-01..02 | Owner sign-off | Pending |

## Notes / evidence
_(add dated entries here)_

### 2026-12-11 — P0-01 git baseline
- Repo already existed (GitHub remote, branch `single_org`), so no `git init`. Working tree was clean before the change.
- `.gitignore`: kept existing `.env*`, `*.tsbuildinfo`, `/node_modules`; added `!.env.example`, `backups/`, `node_modules` (any depth). Verified with `git check-ignore -v`: `.env` ignored, `.env.example` not ignored, `backups/`, `node_modules/` ignored.
- Commit `baseline` on `single_org` contains `.gitignore`, `.env.example`, this file and `CHANGELOG.md`. No application source changed.
- Open: `tsconfig.tsbuildinfo` is still **tracked** despite the ignore rule (`tsc` rewrites it on every run) — untrack in P9-05 (`git rm --cached tsconfig.tsbuildinfo`).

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
