# Architecture — current state and single-organization target

Status: **Draft for review** (Dec 2026). Findings marked ✅ were verified by reading the code; ⚠️ were verified by reading code but not by running it (no `node_modules`, no database in the audit environment); ❓ need confirmation from the project owner.

---

## 1. Current architecture (verified)

| Layer | Implementation |
|---|---|
| App | Next.js 16 App Router, React 19, `reactCompiler`, `cacheComponents`, next-intl (`next.config.ts`) ✅ |
| Route guard | `src/proxy.ts` (Next 16 "proxy", ex-middleware) — JWT check only on `/dashboard`, `/admin`, `/members`, `/reports`, `/settings`, `/users` ✅ |
| Auth | `POST /api/auth/login` → bcrypt check → JWT (`jose`, HS256, 7d) in httpOnly cookie + row in `auth.sessions` with SHA-256 token hash ✅ |
| Current user | `getCurrentUser()` (`src/lib/auth/session.ts`) verifies JWT, then joins session + user + `user_roles` (filtered by `organization_id`) + role; returns `{ id, role: roles.name, organization_id, sessionId, roleId }` ✅ |
| Authorization | Role-**name** string checks: `requireActor()` in `rbac/_lib.ts` (SUPER_ADMIN / "SUPER ADMIN" / ADMIN), `requireRole()` in `lib/auth/permissions.ts`, inline `["ADMIN","SUPER ADMIN"]` in `admin/users/route.ts`. The permission tables are not used for request authorization ✅ |
| Data | PostgreSQL, raw `pg` pool singleton; schemas `core`, `rbac`, `auth`, `audit`; 21–22 tables ✅ |
| Hardware | `POST /api/led` publishes ON/OFF to MQTT topic (new connection per call, fixed clientId) — **no auth** ✅ |
| Frontend state | Redux slices: `auth` (has `organizationId`), `user` (has `organization_id`), `organization` (list) ✅ |
| Docs/API | Swagger from JSDoc; module specs `docs/Modules/001–021` ✅ |
| Tests | None (no test runner, no test files) ✅ |

### Implementation completeness
- **Real:** auth API (login, register, forgot/reset, verify, refresh, sessions, logout), `/api/rbac/*` (~40 routes), `/api/organizations` (list/create), `/api/organizations/[id]` (get/patch, settings, members, statistics, status), `/api/users/me/profile`, `GET /api/admin/users`.
- **Stub (Swagger + console.log or empty file):** `/api/admin/users/[userId]/*`, `POST /api/admin/users`, all ~25 routes under `/api/organizations/[id]/users/*`, `/api/users`, `/api/users/me/{password,sessions,security,avatar,organizations}`, `/api/settings*`, `/api/permissions*`, `/api/roles*`, `/api/members*`, `/api/dashboard*`, `/api/reports*`, `/api/invitations/*`.
- **UI real:** auth pages, dashboard (partial), my-profile, organization-management (5 pages, real API), RBAC pages (large, but driven by `rbac-mock-state-provider` — 12 files use mock state, 2 real fetch calls).
- **UI placeholder (11-line pages):** 15 pages incl. gate-management, device-management, system-settings, audit-logs, change-password, my-sessions.

## 2. Is it really multi-tenant? (verified answer: *partially*)

The **schema** is multi-organization; the **running system is effectively single-organization already**:

- `src/app/api/admin/users/route.ts` (trailing notes) shows the real setup: one organization "Indian Force Security Services" (`IFSS-GROUP-00001`), the admin role was `UPDATE`d to belong to it, and the admin user was attached to it. ✅
- There is **no organization switcher** and no per-request organization selection: login picks the org from the *first* `rbac.user_roles` row (`getUserRoleByUserID`, no ORDER BY, no `is_active` filter). ✅
- ⚠️ A truly "global" user (role with `organization_id IS NULL`, e.g. the documented SUPER_ADMIN design) **cannot log in**: `getOrganizationByOrganizationID(null)` returns a `NextResponse` object instead of a row, `organizationId` becomes `undefined`, the claim is omitted from the JWT, and `verifyAccessToken` rejects tokens whose `organizationId` is neither string nor null. This explains why the admin role was moved into the IFSS org.
- Dev seed `src/lib/db/query/securegatecontrol_rbac_dummy_seed.sql` (deleted in P9-01) created several "Demo Organization N" rows — test data only. ✅ Confirmed by owner (D13): all organizations other than `IFSS-GROUP-00001` are test data and may be deleted (dev DB on 2026-12-11: `ORG-001…010`, `ACME001`, `GST-CODE-01`, `GST-CODE-1`, `ANUJ-002`, `ANUJ-003`).

**Conclusion:** converting to single-organization removes a layer that the product never actually used, and fixes a latent login bug.

## 3. Inventory of multi-organization code

### 3.1 Database (`docs/tables.sql`, `src/lib/db/tables/RBAC_TABLES.sql` — both history now; see `docs/archive/`)
| Object | Org coupling | Decision |
|---|---|---|
| `core.organizations` | the tenant table | **Replace** with single-row `core.company_profile` (data copied from IFSS row) |
| `core.organization_settings` | `(organization_id, setting_key)` | **Replace** with `core.app_settings (setting_key PK, setting_value JSONB)` — same shape minus org |
| `core.user_organizations` | membership | **Remove** (membership_status is redundant with `core.users.status`) |
| `rbac.roles.organization_id` + `uq_roles_global_code` / `uq_roles_org_code` | per-org roles | **Remove column**, single `UNIQUE(code)` |
| `rbac.user_roles.organization_id` + two partial unique indexes | per-org assignment | **Remove column**, single `UNIQUE(user_id, role_id)` |
| `rbac.role_delegations.organization_id` + unique incl. org | per-org delegation | **Remove column**, keep table (ADMIN limits) |
| `rbac.user_data_scopes.organization_id` + composite FK to `user_organizations` | per-org data scope | **Keep table, simplify**: FK `user_id → core.users`, unique `(user_id, scope_type, scope_id)`. Used later for building/gate scoping |
| `audit.audit_logs.organization_id` | informational | **Remove column** (after archiving if data matters) |
| trigger `rbac.validate_user_role_scope()` | enforces org membership | **Replace** with a simple "role exists and active" check (or drop; FK + app check suffices) |
| `rbac.modules`, `permissions`, `role_permissions`, `role_permission_grants`, `role_inheritance`, `route_permissions`, `auth.*` (except none), `core.users`, `core.user_profiles`, `audit.security_events` | none | **Preserve** |

### 3.2 Backend
| Location | Coupling | Decision |
|---|---|---|
| `src/lib/auth/jwt.ts` | `organizationId` in payload + verify | Remove claim |
| `src/lib/auth/session.ts` | `user_roles.organization_id IS NOT DISTINCT FROM $5`; returns `organization_id`; returns `roles.name` | Remove filter/field; return role **code** too |
| `src/types/auth.ts`, `src/layout/header/user-dropdown/type.ts`, `src/redux/slices/user/userTypes.ts`, `src/redux/slices/authSlices.ts` | `organization_id`/`organizationId` fields | Remove |
| `src/app/api/auth/login/route.ts` + `login.repository.ts` | `getOrganizationByOrganizationID` | Remove; fix repository null handling; deterministic role pick |
| `src/app/api/auth/me/route.ts` | returns `organization_id` | Remove; optionally return company name from `company_profile` |
| `src/app/api/rbac/_lib.ts` | `RbacActor.organization_id`, `audit()` inserts org, `roleVisibleTo()` org match, grants query filters `dr/tr.organization_id` | Remove org logic; ADMIN sees all non-system roles |
| `src/app/api/rbac/**` — 15 route files: `roles`, `roles/[roleId]`, `roles/[roleId]/users`, `roles/[roleId]/delegations`, `roles/permission-matrix`, `delegations`, `delegations/[id]`, `permission-grants`, `permission-grants/[id]`, `permission-grants/validate`, `role-inheritance`, `role-inheritance/[id]`, `role-inheritance/validate`, `permissions/[id]/roles`, `permissions/[id]/impact` | `organizationId` query/body params, `"Organization context is missing"` 403s, joins to `core.organizations` | Remove params/filters/joins |
| `src/app/api/organizations/**` | whole namespace | **Replace** by `/api/company` (profile + settings + statistics); stubbed `/users/*` specs move to `/api/admin/users/*` |
| `src/app/api/users/me/organizations/route.ts` (empty) | — | Remove |
| `src/app/api/admin/users/users.repository.ts` | joins `user_organizations` / `organizations` | Remove joins |
| `src/lib/email/templates/organization/organization-created.template.ts` | — | Remove — not imported anywhere in code (only mentioned in `src/lib/email/README.md`) ✅ |
| `src/lib/email/templates/organization/invitation.template.ts` | org wording | Keep for user invitations (also currently unused); reword to company |
| `src/lib/swagger/swagger.config.ts` | "Organizations Management", "User Management - Organization" tags | Replace with "Company", merge user tags |

### 3.3 Frontend
| Location | Decision |
|---|---|
| `src/app/(dashboard)/(admin)/organization-management/**` (page, create-organization, organization-datatable, organization-forms, organization-settings) | Remove list/create/datatable/forms; **reuse `organization-settings` UI** as the Company tab of `/system-settings` |
| `src/layout/app-layout/sidebar/data.tsx` key `organizationManagement` (+ `src/messages/en.json` key `organizationManagement`) | Remove entry; System Settings stays |
| `src/constants/apiEndpoints.ts` `ORGANIZATION` block | Replace with `COMPANY` block |
| `src/redux/slices/organization/*`, `store.ts` registration | Remove slice and its registration in `store.ts` (redux-persist is a dependency but not wired in `src/redux`) |
| RBAC UI: `types/rbac.ts` (`scope: "global" \| "organization"`, `organizationId`), `mock-data/index.ts`, role-form-dialog, role-details-workspace, delegation/permission-grant dialogs & panels, roles, role-inheritance, modules, overview pages | Remove org fields/columns/filters; cheap because UI is mock-driven |

### 3.4 Preserve unchanged
Auth token/session mechanism, bcrypt, cookie config, email infra, MQTT lib (except auth on `/api/led`), my-profile feature, RBAC rules (system-role protection, grants, delegation, inheritance), module specs, UI shell/sidebar/i18n.

## 4. Other issues found (not org-related, but block a production single-org release)

| # | Issue | Severity |
|---|---|---|
| S1 | `src/lib/mqtt/password.txt` contains credentials in the source tree | Critical |
| S2 | `POST /api/led` publishes hardware commands with no authentication | Critical — **code fixed in P1-02** (auth + audit); authorized-path test pending |
| S3 | `proxy.ts` private-route list misses almost all real URLs (`/gate-control`, `/user-management`, `/role-permission-management/*`, `/my-profile`, …) | High — **fixed in P1-01** (private by default) |
| S4 | Authorization by role *name* with inconsistent spellings (`SUPER_ADMIN`, `SUPER ADMIN`) | High |
| S5 | Login: repositories return `NextResponse` instead of `null`; non-existent email yields 403 "not active" vs wrong password 400 → user enumeration; status revealed before password check; message says "confirm password" | High — **fixed in P1-03** |
| S6 | Login picks an arbitrary `user_roles` row (no `is_active`, no ORDER BY) | Medium — **fixed in P1-03** (oldest active, non-expired, active role) |
| S7 | Two drifted schema files; no migrations; seed creates multi-org demo data | Medium |
| S8 | `route copy.ts` duplicates in `rbac/role-permissions/**` (Next may treat `route copy.ts` as non-route, but they confuse search/grep) | Low |
| S9 | No `.env.example`; README is create-next-app default | Low |
| S10 | MQTT: connection per publish, fixed `clientId` (two instances would kick each other) | Medium (affects Gate Control later) |

## 5. Target architecture

```
                       ┌─────────────────────────────┐
 Browser ──cookie──►   │ proxy.ts  (all dashboard URLs│ → redirect /login if no valid JWT
                       └──────────────┬──────────────┘
                                      ▼
 Route handler ──► requirePermission("CODE")  ──► getCurrentUser()
                       │                             (session row + user ACTIVE + role active)
                       ▼
               effective permissions = role_permissions ∪ inherited (role_inheritance)
                       │
                       ▼
               repository (pg, parameterized) ──► audit()
```

- **Company context** is implicit. `core.company_profile` (exactly one row, enforced by `id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id)`) and `core.app_settings` are read where needed; nothing is passed per request.
- **Identity:** JWT `{ sub, jti, roleId, userRole(code) }`; **exactly one active role per user** (D10). Enforced in the DB by a partial unique index on `rbac.user_roles (user_id) WHERE is_active` (added in 0002); inactive/expired history rows may remain. Effective permissions = permissions of that one role ∪ roles it inherits via `role_inheritance` (no union across user roles).
- **Company:** the kept organization is `IFSS-GROUP-00001` "Indian Force Security Services" (D11); default timezone `Asia/Kolkata` (D12).
- **Authorization:** new `src/lib/auth/authorize.ts` exporting `requireUser()`, `requirePermission(code | code[])`, `hasPermission()`; SUPER_ADMIN short-circuits to allow. `requireActor()` becomes a thin wrapper during transition. Page-level checks in server components use the same helpers.
- **Administration model:** SUPER_ADMIN: everything incl. system roles, company profile, settings, creating ADMINs. ADMIN: manage operational users/roles, limited to permissions granted via `role_permission_grants` and target roles in `role_delegations`.
- **Intra-company scoping:** `rbac.user_data_scopes(user_id, scope_type, scope_id)`; scope types introduced with Buildings/Gates modules (`BUILDING`, `GATE`, `DEPARTMENT`).
- **API namespaces:** `/api/auth/*`, `/api/users/me/*` (self-service), `/api/admin/users/*` (user management), `/api/rbac/*`, `/api/company` (+ `/settings`, `/statistics`), later `/api/buildings`, `/api/gates`, `/api/devices`, … No `/api/organizations`.

## 6. Decision log

| ID | Decision | Reason | Status |
|---|---|---|---|
| D1 | Remove organization scoping from schema and code (not "hide one org row") | Org layer is unused in practice, adds a param to every query/new module, and causes the global-login bug | Proposed |
| D2 | Single-row `core.company_profile` + key/value `core.app_settings` | Keeps company identity/settings features of org-management without tenant semantics; settings code reusable | Proposed |
| D3 | Keep SUPER_ADMIN and ADMIN | Matches the former `docs/RBAS.md` responsibilities and existing grant/delegation rules | **Accepted** (owner, 2026-12-11) |
| D4 | Keep `role_delegations`, `role_permission_grants`, `role_inheritance`, `user_data_scopes` (minus org) | They model ADMIN limits and intra-company scoping, still needed | Proposed |
| D5 | Authorize by role code / permission code | Names are editable display text; spellings already diverge | Proposed |
| D6 | Expand → switch → contract migration | Lets code and DB change independently, no big-bang downtime, rollback possible until contract step | Proposed |
| D7 | Plain numbered SQL migrations + small Node runner (`scripts/migrate.mjs`, uses existing `pg`) | No new dependency, fits raw-SQL style | Proposed (alt: node-pg-migrate) |
| D8 | Existing sessions are revoked at cut-over (users re-login) | JWT shape changes; simpler than dual-format verification | **Accepted** (owner, 2026-12-11) |
| D9 | Vitest for unit tests of auth/RBAC helpers + Node smoke script for API | Zero tests today; auth changes are high-risk | **Accepted** (owner, 2026-12-11) — Vitest added as a dev dependency (TASKS P0-09) |
| D10 | A user has at most **one active role**; multi-role users are not supported | Matches current login/JWT (`roleId`), simplest permission model; rejected alternative: several active roles with union of permissions | **Accepted** (owner, 2026-12-11) — alternative **Rejected** |
| D11 | The kept organization (→ `core.company_profile`) is `IFSS-GROUP-00001` "Indian Force Security Services" | Only org with the real admin assignment; owner first answered "other", then confirmed this code from the live list | **Accepted** (owner, 2026-12-11) |
| D12 | Default company timezone `Asia/Kolkata` | Company location | **Accepted** (owner, 2026-12-11) |
| D13 | All organizations except `IFSS-GROUP-00001` (the "Demo Organization N" rows and `ACME001`, `GST-CODE-01`, `GST-CODE-1`, `ANUJ-002`, `ANUJ-003`) are test data and may be deleted, together with their roles/assignments/delegations | Not real customers; deleting them avoids role-code collisions | **Accepted** (owner, 2026-12-11) |
| D14 | Soak period on staging before the destructive contract migration (0005): **2 weeks** | Rollback of 0005 is restore-only | **Accepted** (owner, 2026-12-11) |
| D15 | Test-data cleanup (P2-03 R1–R3) is migration `0001_single_org_data_cleanup.sql`, not a separate data script; deleted rows are copied to schema `migration_archive` so its down section can restore them; 0005 (contract) drops the archive | Owner asked for it as the first migration; archiving keeps the expand phase reversible (D6) without a restore | **Accepted** (owner instruction, 2026-12-11) — supersedes the "separate data script" wording in P2-03 |
| D16 | Role visibility (§9): SUPER_ADMIN sees and may change every role; ADMIN **sees every role**, may change only **non-system** roles, system roles (`SUPER_ADMIN`, `ADMIN`) are read-only to ADMIN; ADMIN assigns only permissions granted to its own role (`role_permission_grants.delegator_role_id`) | Former `docs/RBAS.md` §2/§7 (git `9fcc2d1`): ADMIN creates operational and custom roles, "within allowed permissions", never ADMIN/SUPER ADMIN, never raises its own privileges. One company → nothing to hide from ADMIN; protection is on writes | **Proposed** — implemented in P5-01 (rule suggested in the task prompt); owner to confirm |
| D17 | Contract migration 0005 triggers: keep `trg_validate_user_role_scope` with the org-free `rbac.validate_user_role_scope()` from 0003 (role exists and is active), **recreated** as `BEFORE INSERT OR UPDATE OF user_id, role_id` because the old column list named `organization_id`; **drop** `trg_validate_role_delegation_scope` and `rbac.validate_role_delegation_scope()` (no-op since 0003; FKs guarantee both roles exist) | §5 row "trigger `rbac.validate_user_role_scope()` → Replace"; the delegation trigger only compared organizations | **Accepted** (owner approved the P8-01 contract migration, 2026-12-12) |

## 7. Performance & scalability notes
Removing org filters simplifies indexes (`idx_*_organization` dropped) and queries; no performance risk. Effective-permission lookup per request adds 1 query — cache per request (React `cache()`) and optionally embed permission codes in session row later if needed. Single company ≠ single server: keep the pool singleton and stateless handlers so horizontal scaling stays possible (fix S10 before running 2+ instances).

## 8. Permission codes

Source of truth: `db/seeds/0001_reference_data.sql` (TASKS P2-05). Later phases (`requirePermission(code)`, P4–P7) use these codes; never check role names. Derived from the module index (`docs/Modules/module_name.txt` in commit `9fcc2d1` — the per-module spec files are empty except Live Monitoring), the sidebar (`src/layout/app-layout/sidebar/data.tsx`), the `/api/rbac/*` routes and the user-management permission table (`src/app/api/admin/user_management.md`).

**Format:** `<resource>.<action>` or `<area>.<resource>.<action>`, lowercase snake_case. Standard actions `read`, `create`, `update`, `delete`; special actions are named for the operation (`gate.control`, `visitors.check_in`, `rbac.roles.assign`). "Organization Management" became **Company Settings** (`company.*`). Account pages (my profile, change password, my sessions, logout) need only a logged-in user — no permission codes.

| Module (code) | Permission codes |
|---|---|
| Dashboard (`DASHBOARD`) | `dashboard.read` |
| Live Monitoring (`LIVE_MONITORING`) | `live_monitoring.read` |
| Employee Access (`EMPLOYEE_ACCESS`) | `employee_access.read` |
| Visitor Management (`VISITORS`) | `visitors.read` `visitors.create` `visitors.update` `visitors.delete` `visitors.approve` `visitors.check_in` `visitors.check_out` |
| Gate Control (`GATE_CONTROL`) | `gate.status.read` `gate.control` (MQTT commands, e.g. `POST /api/led`) |
| Access Logs (`ACCESS_LOGS`) | `access_logs.read` `access_logs.export` |
| Reports (`REPORTS`) | `reports.read` `reports.export` |
| Building Management (`BUILDINGS`) | `buildings.read` `buildings.create` `buildings.update` `buildings.delete` |
| Company Settings (`COMPANY`) | `company.read` `company.update`* |
| Employee Management (`EMPLOYEES`) | `employees.read` `employees.create` `employees.update` `employees.delete` |
| Credential Management (`CREDENTIALS`) | `credentials.read` `credentials.create` `credentials.update` `credentials.delete` |
| User Management (`USERS`) | `users.read` `users.create` `users.update` `users.delete` `users.status.update` `users.activate` `users.suspend` `users.disable` `users.unlock` `users.email.resend` `users.password.reset` `users.profile.read` `users.profile.update` `users.sessions.read` `users.sessions.revoke` `users.activity.read` `users.audit.read` `users.export` |
| Role & Permission Management (`RBAC`) | `rbac.roles.read` `rbac.roles.create` `rbac.roles.update` `rbac.roles.delete` `rbac.roles.assign` `rbac.role_permissions.update` · `rbac.permissions.read` `rbac.permissions.create`* `rbac.permissions.update`* `rbac.permissions.delete`* · `rbac.modules.read` `rbac.modules.create`* `rbac.modules.update`* `rbac.modules.delete`* · `rbac.role_inheritance.read` `rbac.role_inheritance.create`* `.update`* `.delete`* · `rbac.delegations.read` `rbac.delegations.create`* `.update`* `.delete`* · `rbac.permission_grants.read` `rbac.permission_grants.create`* `.update`* `.delete`* |
| Gate Management (`GATES`) | `gates.read` `gates.create` `gates.update` `gates.delete` |
| Device Management (`DEVICES`) | `devices.read` `devices.create` `devices.update` `devices.delete` |
| Audit Logs (`AUDIT_LOGS`) | `audit_logs.read` `audit_logs.export` |
| System Settings (`SETTINGS`) | `settings.read` `settings.update`* |

86 codes in 17 modules. **\* = system-level (17 codes): SUPER_ADMIN only**, not granted to ADMIN by the seed — `company.update`, `settings.update`, and create/update/delete of `rbac.permissions`, `rbac.modules`, `rbac.role_inheritance`, `rbac.delegations`, `rbac.permission_grants` (the catalog and the rules that limit ADMIN, D3).

**Default role permissions** (seed):

| Role | Type | Permissions |
|---|---|---|
| `SUPER_ADMIN` (name "SUPER ADMIN") | SYSTEM | all 86 (re-granted on every seed run; also short-circuits in `requirePermission`) |
| `ADMIN` (name "ADMIN") | SYSTEM | all except the 17 system-level codes = 69 (re-granted on every seed run) |
| `SUPERVISOR` | CUSTOM | dashboard, live monitoring, employee access read; visitors read/create/update/approve/check_in/check_out; `gate.status.read` `gate.control`; access logs read/export; reports read/export; `employees.read` `gates.read` `devices.read` (18) |
| `GUARD` | CUSTOM | `dashboard.read` `live_monitoring.read` `employee_access.read` `visitors.read` `visitors.create` `visitors.check_in` `visitors.check_out` `gate.status.read` `gate.control` `access_logs.read` (10) |
| `DATA_ENTRY_OPERATOR` | CUSTOM | `dashboard.read` `employees.read/create/update` `visitors.read/create/update` `credentials.read` (8) |

Operational-role defaults are inserted only when the seed creates the role, so administrators' later changes are not undone. Role names "SUPER ADMIN"/"ADMIN" match the name checks still in `rbac/_lib.ts` (`isSuperAdmin`/`isAdmin`); they become plain display text once P4 authorizes by code (D5).

**Legacy codes** in existing databases (`users.view`, `roles.view`, `members.*`, `DEMO_VIEW_n`, …; modules `MODULE_n`, `MEMBERS`, `PERMISSIONS`, `ROLES`) are not used by any code and are left untouched by the seed; the existing `SUPER_ADMIN` keeps them. Removing them needs its own task.

## 9. Role visibility and system-role protection (D16, P5-01)

Implemented in `src/app/api/rbac/_lib.ts`. Source: former `docs/RBAS.md` §2 "Who creates whom" and §7 "SUPER ADMIN and ADMIN boundaries" (deleted in `9bff459`; `git show 9fcc2d1:docs/RBAS.md`).

| Actor | Read a role (`roleVisibleTo`) | Change a role (`canModifyRole`: edit, status, delete, permissions) | Assign a permission to a role (`validatePermissionAssignment`) |
|---|---|---|---|
| SUPER_ADMIN | every role | every role (delete of system roles stays refused by the route) | any existing, active permission |
| ADMIN | every role, system roles included | **non-system roles only** (`is_system = FALSE`; the `roles_check` constraint ties it to `role_type = 'CUSTOM'`) | only permissions with a `rbac.role_permission_grants` row whose `delegator_role_id` = the ADMIN's own role; refused on system roles (`SYSTEM_ROLE_PROTECTED`) |
| anyone else holding the route's `rbac.*` code (P5-08) | every role | non-system roles only (same as ADMIN) | only granted permissions (same as ADMIN) |

Rules behind it:
- One company → there is no "other organization's role" to hide. Listing every role lets ADMIN see what exists, including the roles it cannot touch.
- ADMIN's own role is `ADMIN`, a system role, so ADMIN can never add permissions to itself or edit `SUPER_ADMIN`/`ADMIN` (no self-escalation).
- Checks compare role **codes** (`SUPER_ADMIN`, `ADMIN`) and the `is_system` flag, never role names.
- Delegations, permission grants and role inheritance (P5-04..P5-06): SUPER_ADMIN and ADMIN read all of them; ADMIN may create, change or remove only those whose roles are **all non-system** — a link that involves `SUPER_ADMIN` or `ADMIN` is read-only to ADMIN (403; validate endpoints report it as invalid). Before P5 the same effect came from organization scoping (system roles had no organization).
- Since P5-08 the route's permission code decides first: the seed makes delegation, grant and inheritance **writes** system-level, so ADMIN reads them but gets 403 on create/change/remove. The ADMIN rules above still apply to any non-SUPER_ADMIN role that is given those codes.
- Role inheritance direction: the child role gets the parent role's permissions. A new link (parent P, child C) is refused as a cycle when C is already an ancestor of P.
- Restricting an ADMIN to parts of the company (buildings, gates) is a *data* scope (`rbac.user_data_scopes`), not role visibility.
- Open question for the owner (not changed in P5-01): the grant check matches on `delegator_role_id` only, not on `target_role_id` — a grant made for role A also lets ADMIN assign that permission to role B. See TASKS Notes P5-01.

