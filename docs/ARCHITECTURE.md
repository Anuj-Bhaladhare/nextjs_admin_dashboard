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
- Dev seed `src/lib/db/query/securegatecontrol_rbac_dummy_seed.sql` creates several "Demo Organization N" rows — test data only. ❓ confirm.

**Conclusion:** converting to single-organization removes a layer that the product never actually used, and fixes a latent login bug.

## 3. Inventory of multi-organization code

### 3.1 Database (`docs/tables.sql`, `src/lib/db/tables/RBAC_TABLES.sql`)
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
| S2 | `POST /api/led` publishes hardware commands with no authentication | Critical |
| S3 | `proxy.ts` private-route list misses almost all real URLs (`/gate-control`, `/user-management`, `/role-permission-management/*`, `/my-profile`, …) | High |
| S4 | Authorization by role *name* with inconsistent spellings (`SUPER_ADMIN`, `SUPER ADMIN`) | High |
| S5 | Login: repositories return `NextResponse` instead of `null`; non-existent email yields 403 "not active" vs wrong password 400 → user enumeration; status revealed before password check; message says "confirm password" | High |
| S6 | Login picks an arbitrary `user_roles` row (no `is_active`, no ORDER BY) | Medium |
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
- **Identity:** JWT `{ sub, jti, roleId, userRole(code) }`; one active primary role per user for now (current behaviour). Multiple roles per user remain possible in the schema (`user_roles`) — ❓ confirm whether needed; if yes, effective permissions = union.
- **Authorization:** new `src/lib/auth/authorize.ts` exporting `requireUser()`, `requirePermission(code | code[])`, `hasPermission()`; SUPER_ADMIN short-circuits to allow. `requireActor()` becomes a thin wrapper during transition. Page-level checks in server components use the same helpers.
- **Administration model:** SUPER_ADMIN: everything incl. system roles, company profile, settings, creating ADMINs. ADMIN: manage operational users/roles, limited to permissions granted via `role_permission_grants` and target roles in `role_delegations`.
- **Intra-company scoping:** `rbac.user_data_scopes(user_id, scope_type, scope_id)`; scope types introduced with Buildings/Gates modules (`BUILDING`, `GATE`, `DEPARTMENT`).
- **API namespaces:** `/api/auth/*`, `/api/users/me/*` (self-service), `/api/admin/users/*` (user management), `/api/rbac/*`, `/api/company` (+ `/settings`, `/statistics`), later `/api/buildings`, `/api/gates`, `/api/devices`, … No `/api/organizations`.

## 6. Decision log

| ID | Decision | Reason | Status |
|---|---|---|---|
| D1 | Remove organization scoping from schema and code (not "hide one org row") | Org layer is unused in practice, adds a param to every query/new module, and causes the global-login bug | Proposed |
| D2 | Single-row `core.company_profile` + key/value `core.app_settings` | Keeps company identity/settings features of org-management without tenant semantics; settings code reusable | Proposed |
| D3 | Keep SUPER_ADMIN and ADMIN | Matches `docs/RBAS.md` responsibilities and existing grant/delegation rules | ❓ Owner to confirm (alt: merge into ADMIN) |
| D4 | Keep `role_delegations`, `role_permission_grants`, `role_inheritance`, `user_data_scopes` (minus org) | They model ADMIN limits and intra-company scoping, still needed | Proposed |
| D5 | Authorize by role code / permission code | Names are editable display text; spellings already diverge | Proposed |
| D6 | Expand → switch → contract migration | Lets code and DB change independently, no big-bang downtime, rollback possible until contract step | Proposed |
| D7 | Plain numbered SQL migrations + small Node runner (`scripts/migrate.mjs`, uses existing `pg`) | No new dependency, fits raw-SQL style | Proposed (alt: node-pg-migrate) |
| D8 | Existing sessions are revoked at cut-over (users re-login) | JWT shape changes; simpler than dual-format verification | Proposed |
| D9 | Vitest for unit tests of auth/RBAC helpers + Node smoke script for API | Zero tests today; auth changes are high-risk | ❓ Owner to confirm adding dev dependency |

## 7. Performance & scalability notes
Removing org filters simplifies indexes (`idx_*_organization` dropped) and queries; no performance risk. Effective-permission lookup per request adds 1 query — cache per request (React `cache()`) and optionally embed permission codes in session row later if needed. Single company ≠ single server: keep the pool singleton and stateless handlers so horizontal scaling stays possible (fix S10 before running 2+ instances).
