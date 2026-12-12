# Database — single-organization schema and migration

Engine: PostgreSQL (extension `pgcrypto`). Access: raw `pg` pool (`src/lib/db/client.ts`). Schemas: `core`, `rbac`, `auth`, `audit`.

> The SQL below is a **design draft** for review. It has not been run. Do not apply anything until P0-04 (identify live schema) and P0-05 (backup) are done.

## 1. Source-of-truth problem (resolved: only `db/migrations/` defines the schema — P9-01, 2026-12-12)

| File | Notes |
|---|---|
| `docs/tables.sql` | 21 tables, no `core.user_profiles`. Deleted from the tree in `9bff459`; read it with `git show 9fcc2d1:docs/tables.sql` |
| `src/lib/db/tables/RBAC_TABLES.sql` → **`docs/archive/RBAC_TABLES.sql`** (P9-01) | identical to `docs/tables.sql` plus `core.user_profiles` (used by `/api/users/me/profile`) |
| `src/lib/db/query/AUTH.sql` → **`docs/archive/AUTH.sql`** (P9-01, personal data replaced by placeholders); `securegatecontrol_rbac_dummy_seed.sql` **deleted** (P9-01; replaced by `db/seeds/`) | ad-hoc queries / multi-org demo seed |

Plan: dump the live schema (`pg_dump --schema-only`) → commit as `db/migrations/0000_baseline.sql` → mark the two `.sql` files as historical (header comment pointing to `db/migrations`). From then on, **only migrations change the schema**.

### 1.1 Live schema vs files (P0-04, 2026-12-11)

Live DB: `secure_gate_control` on `localhost:5432`, PostgreSQL 16.16, extensions `pgcrypto 1.3`, `plpgsql`. Dump: `backups/live_schema_20261211.sql` (gitignored).
Method: `RBAC_TABLES.sql` loaded into a scratch DB; catalog queries (tables, columns with type/null/default, constraints with definition, indexes with definition, non-internal triggers, function bodies by md5, views/sequences) diffed against the live DB.

| Object type | Live | `RBAC_TABLES.sql` | `docs/tables.sql` |
|---|---|---|---|
| Tables (core/rbac/auth/audit) | 22 (core 5, rbac 10, auth 5, audit 2) | 22 | 21 |
| Columns | 197 | 195 | 171 |
| Constraints | 92 | 92 | 90 |
| Indexes | 80 | 80 | 79 |
| Triggers | 2 | 1 | 1 |
| Functions | 2 | 1 | 1 |
| Views / sequences | 0 | 0 | 0 |

**Differences — live DB has, the files do not:**
1. `rbac.roles.deleted_at TIMESTAMPTZ NULL` and `rbac.roles.deleted_by UUID NULL` (no FK, no index). Not referenced anywhere in `src/`.
2. Trigger `trg_validate_role_delegation_scope` (BEFORE INSERT OR UPDATE ON `rbac.role_delegations`, FOR EACH ROW) → function `rbac.validate_role_delegation_scope()`. It raises *"Delegator and target roles must belong to the delegation organization"* when `rbac.roles.organization_id` of the delegator or target role `IS DISTINCT FROM NEW.organization_id`. **Not covered by §4/§5 — see warnings there.**

**`docs/tables.sql` additionally lacks** `core.user_profiles` (24 columns, `user_profiles_pkey` PK (user_id), `user_profiles_user_id_fkey` → `core.users(id)` ON DELETE CASCADE), which exists live.

Everything else (all other columns, every constraint and index definition, `rbac.validate_user_role_scope()` body, trigger `trg_validate_user_role_scope`) is identical between live and `RBAC_TABLES.sql`. → **`RBAC_TABLES.sql` + the two items above = live.** Use the dump, not either file, for `0000_baseline.sql`.

### 1.2 Real names of objects §5 plans to drop

| Table | Object | Real name (live) | Definition | §5 status |
|---|---|---|---|---|
| `rbac.user_data_scopes` | FK | `user_data_scopes_user_id_organization_id_fkey` | `(user_id, organization_id) → core.user_organizations(user_id, organization_id)` ON DELETE CASCADE | name correct |
| `rbac.user_data_scopes` | UNIQUE | `user_data_scopes_user_id_organization_id_scope_type_scope_i_key` (truncated to 63 chars) | `(user_id, organization_id, scope_type, scope_id)` | name not given in §5 |
| `rbac.user_data_scopes` | index | `idx_user_data_scopes_user` | `(user_id, organization_id)` | missing in §5 (drops with the column; recreate on `(user_id)`) |
| `rbac.roles` | FK | `roles_organization_id_fkey` | → `core.organizations(id)` **ON DELETE CASCADE** | drops with column |
| `rbac.roles` | index | `uq_roles_global_code` | UNIQUE `(code) WHERE organization_id IS NULL` | name correct |
| `rbac.roles` | index | `uq_roles_org_code` | UNIQUE `(organization_id, code) WHERE organization_id IS NOT NULL` | name correct |
| `rbac.roles` | index | `idx_roles_organization` | `(organization_id)` | name correct |
| `rbac.user_roles` | FK | `user_roles_organization_id_fkey` | → `core.organizations(id)` **ON DELETE CASCADE** | drops with column |
| `rbac.user_roles` | index | `uq_user_roles_global` | UNIQUE `(user_id, role_id) WHERE organization_id IS NULL` | name correct |
| `rbac.user_roles` | index | `uq_user_roles_org` | UNIQUE `(user_id, role_id, organization_id) WHERE organization_id IS NOT NULL` | name correct |
| `rbac.user_roles` | index | `idx_user_roles_org` | `(organization_id)` | name correct |
| `rbac.user_roles` | trigger | `trg_validate_user_role_scope` → `rbac.validate_user_role_scope()` | compares role org with `NEW.organization_id` | name correct |
| `rbac.role_delegations` | FK | `role_delegations_organization_id_fkey` | → `core.organizations(id)` ON DELETE CASCADE | drops with column |
| `rbac.role_delegations` | UNIQUE | `role_delegations_organization_id_delegator_role_id_target_r_key` (truncated) | `(organization_id, delegator_role_id, target_role_id)` | drops with column (as §5 says) |
| `rbac.role_delegations` | trigger | `trg_validate_role_delegation_scope` → `rbac.validate_role_delegation_scope()` | see 1.1 item 2 | **missing in §4 and §5** |
| `audit.audit_logs` | FK | `audit_logs_organization_id_fkey` | → `core.organizations(id)` ON DELETE SET NULL | drops with column |
| `audit.audit_logs` | index | `idx_audit_organization` | `(organization_id)` | name correct |
| `core.user_organizations` | PK / UNIQUE / CHECK / FK / index | `user_organizations_pkey`, `user_organizations_user_id_organization_id_key`, `user_organizations_user_id_organization_id_membership_statu_key`, `user_organizations_membership_status_check`, `user_organizations_user_id_fkey`, `user_organizations_organization_id_fkey`, `idx_user_organizations_org` | — | drop with table |
| `core.organization_settings` | PK / UNIQUE / FK | `organization_settings_pkey`, `organization_settings_organization_id_setting_key_key`, `organization_settings_organization_id_fkey` | — | drop with table |
| `core.organizations` | PK / UNIQUE / CHECK | `organizations_pkey`, `organizations_code_key`, `organizations_status_check` | — | drop with table (after all inbound FKs above are gone) |

Note: the FKs from `rbac.roles`, `rbac.user_roles` and `rbac.role_delegations` to `core.organizations` are **ON DELETE CASCADE**. Deleting a demo organization (P2-03 resolution) deletes its roles, role assignments, delegations, settings and memberships, and nulls its audit rows. Owner decision D13: all organizations except `IFSS-GROUP-00001` are test data and will be deleted — run pre-check 7 (§6) first to see which users lose their only role.

Live data at P0-05 (dev DB): 16 organizations, 25 roles, 11 users, 11 user_roles, 10 role_delegations — the dev DB is multi-org demo data, so pre-checks (§6) will have hits.

## 2. Migration mechanism (D7)

```
db/
  migrations/
    0000_baseline.sql                 # snapshot of live schema (no-op on existing DB)
    0001_single_org_data_cleanup.sql  # P2-03 R1–R3: delete demo users / dup SUPER_ADMIN / test orgs (archived, reversible)
    0002_company_profile_expand.sql
    0003_rbac_single_org_expand.sql
    0004_revoke_sessions_single_org.sql # P4-08 cut-over: revoke all sessions (D8); no down section
    0005_single_org_contract.sql      # destructive — run only after code cut-over (was planned as 0004; renumbered in P4-08 —
                                      #   the applied 0001's comments still say "0004", applied files are never edited)
  seeds/
    0001_reference_data.sql          # company profile (fresh install), modules, permissions, roles (idempotent)
    0002_dev_users.sql               # dev only — GENERATED by scripts/generate-dev-users-seed.mjs, gitignored, runs only with --dev
scripts/migrate.mjs                  # applies pending files in order inside a transaction,
                                     # records them in public.schema_migrations(name, applied_at)
```
`npm run db:migrate`, `npm run db:seed` scripts are added to `package.json`. The runner uses the existing `pg` dependency and `DATABASE_URL`.

**As built (P2-01, 2026-12-11):**

| Command | Effect |
|---|---|
| `npm run db:migrate` | applies pending `db/migrations/NNNN_*.sql` in name order, each in its own transaction, recorded in `public.schema_migrations(name TEXT PK, applied_at TIMESTAMPTZ)`; stops at the first error (that file is rolled back, later files not run) |
| `npm run db:migrate:status` | lists applied / pending / recorded-but-missing files; read-only (does not create the history table) |
| `node scripts/migrate.mjs --mark-applied <name>` | records a file as applied without running it (used once for `0000_baseline.sql` on existing DBs) |
| `node scripts/migrate.mjs --down <name>` | runs the file's down section in a transaction and removes its history row; refuses if the file is not applied or has no down section |
| `npm run db:seed` | runs every `db/seeds/*.sql` in name order, each in a transaction; nothing recorded, so seed files **must be idempotent**; skips dev-only files (`*_dev_*.sql`) |
| `npm run db:seed:dev` | same, plus dev-only files; refused when `NODE_ENV=production` (P2-05) |
| `npm run db:seed:dev-users:generate` | writes `db/seeds/0002_dev_users.sql` from `TEST_<ROLE>_EMAIL/PASSWORD` (bcrypt hashes only; gitignored; existing emails left untouched) |
| `npm run db:create-super-admin [-- --force]` | prompts for first name, email, hidden password; creates an ACTIVE, email-verified user with role `SUPER_ADMIN` + audit row in one transaction; refuses if an active SUPER_ADMIN exists (unless `--force`) or the email is taken |

**New installation:** `npm run db:migrate` → `npm run db:seed` → `npm run db:create-super-admin` → log in. Existing database: `--mark-applied 0000_baseline.sql` first (above), then the same.

Conventions:
- **Down section:** everything below a line that is exactly `-- down` is the down part; everything above it is the up part (only the up part runs on migrate). `0000_baseline.sql` has no down section.
- **File names:** `NNNN_lowercase_description.sql`; other `.sql` names in `db/migrations` make the runner stop.
- **Env:** `DATABASE_URL` from the real environment, else `.env.local`, else `.env` (same precedence as Next.js). The connected database and user are printed; the password never is.
- Session settings changed by a file (`SET …`) are reset after each file (`RESET ALL`). One run at a time per DB (`pg_advisory_lock`).
- Statements that cannot run in a transaction (`CREATE INDEX CONCURRENTLY`, `VACUUM`) are not supported — put them in a manual runbook step.

`0000_baseline.sql` = `backups/live_schema_20261211.sql` minus `\restrict`/`\unrestrict` (psql-only) and `COMMENT ON EXTENSION` (needs extension ownership). Verified on an empty scratch DB: applying it yields the same 22 tables / 197 columns / 92 constraints / 80 indexes / 2 triggers / 2 functions as the live DB (7 CHECK constraints differ only in how PostgreSQL re-prints `= ANY (ARRAY[…])` after a dump/restore; same values).

## 3. Expand step — 0002 (non-destructive) — written: `db/migrations/0002_company_profile_expand.sql`

`:'company_code'` is a placeholder for the real organization's code: **`IFSS-GROUP-00001`** (owner decision D11; present in the live dev DB as "Indian Force Security Services", ACTIVE). The final migration file hardcodes this value, because the Node runner does not support psql variables. The same applies to the pre-checks in §6.

```sql
-- Company identity: exactly one row.
CREATE TABLE core.company_profile (
    id          BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    name        VARCHAR(200) NOT NULL,
    code        VARCHAR(80)  NOT NULL,
    description TEXT,
    legal_name  VARCHAR(255),
    email       VARCHAR(255),
    phone       VARCHAR(30),
    address     JSONB NOT NULL DEFAULT '{}'::jsonb,
    timezone    VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',   -- D12 (owner-confirmed)
    logo_url    TEXT,
    updated_by  UUID REFERENCES core.users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE core.app_settings (
    setting_key   VARCHAR(150) PRIMARY KEY,
    setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by    UUID REFERENCES core.users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Copy the real organization (IFSS) — choose it explicitly, never "first row".
INSERT INTO core.company_profile (name, code, description)
SELECT name, code, description FROM core.organizations WHERE code = :'company_code'
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.app_settings (setting_key, setting_value)
SELECT s.setting_key, s.setting_value
FROM core.organization_settings s
JOIN core.organizations o ON o.id = s.organization_id
WHERE o.code = :'company_code'
ON CONFLICT (setting_key) DO NOTHING;
```

## 4. Expand step — 0003 (make org columns optional, add single-org constraints) — written: `db/migrations/0003_rbac_single_org_expand.sql`

```sql
-- Pre-checks (migration aborts if any returns rows): see §6.

ALTER TABLE rbac.role_delegations ALTER COLUMN organization_id DROP NOT NULL;
ALTER TABLE rbac.user_data_scopes ALTER COLUMN organization_id DROP NOT NULL;

-- Future-proof uniqueness that does not depend on organization.
CREATE UNIQUE INDEX uq_roles_code_single_org        ON rbac.roles (code);
CREATE UNIQUE INDEX uq_user_roles_single_org        ON rbac.user_roles (user_id, role_id);
CREATE UNIQUE INDEX uq_role_delegations_single_org  ON rbac.role_delegations (delegator_role_id, target_role_id);

-- D10: at most one active role per user (pre-check 4 must return no rows first).
CREATE UNIQUE INDEX uq_user_roles_one_active        ON rbac.user_roles (user_id) WHERE is_active;

-- Role-assignment trigger: stop requiring org membership.
CREATE OR REPLACE FUNCTION rbac.validate_user_role_scope()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM rbac.roles WHERE id = NEW.role_id AND is_active) THEN
        RAISE EXCEPTION 'Role does not exist or is inactive';
    END IF;
    RETURN NEW;
END;
$$;
```
> ✅ **Handled in 0003 (P2-04):** `rbac.validate_role_delegation_scope()` is replaced by an org-free version (FKs guarantee the roles exist); the down section restores the original body. Original note: the live trigger `trg_validate_role_delegation_scope` / `rbac.validate_role_delegation_scope()` is not handled here. Once code inserts delegations with `organization_id = NULL` while roles still carry an org id, it raises an exception. 0002 must also replace that function (e.g. "both roles exist and are active") — to be written in P2-04.

After 0003, code that no longer sends `organization_id` keeps working against the old columns (nullable), and old code still works too → safe rollback window.

## 5. Contract step — 0005 (destructive; requires backup + TASKS P8-01 sign-off) — written: `db/migrations/0005_single_org_contract.sql`; owner sign-off 2026-12-12; **applied on dev 2026-12-12** (staging P8-02 / production P8-03 pending; runbook in CHANGELOG "Deployment notes")

> **P8-01 (2026-12-12):** the file implements the sketch below with the real names (re-verified on dev, read-only), plus: a guard `DO` block that aborts if `core.organizations` has >1 row, `core.company_profile` ≠ 1 row, an `organization_settings` key is missing from `app_settings`, or `user_data_scopes` would collide on `(user_id, scope_type, scope_id)`; **recreating `trg_validate_user_role_scope` without `organization_id` in its `UPDATE OF` list before the column drop** (otherwise `DROP COLUMN` fails on the trigger dependency — not in the sketch); dropping the delegation trigger + function (D17); unique `user_data_scopes_user_id_organization_id_scope_type_scope_i_key` → `user_data_scopes_user_id_scope_type_scope_id_key`, FK → `user_data_scopes_user_id_fkey` (`core.users`, CASCADE), `idx_user_data_scopes_user` on `(user_id)`; `DROP SCHEMA migration_archive CASCADE`. No `CASCADE` on column/table drops, so an unknown dependency fails the migration instead of silently dropping things. No down section. The SQL below is the original sketch.

```sql
-- user_data_scopes: re-point FK from user_organizations to users
ALTER TABLE rbac.user_data_scopes DROP CONSTRAINT IF EXISTS user_data_scopes_user_id_organization_id_fkey;
ALTER TABLE rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_user_fk FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;
-- (drop old unique (user_id, organization_id, scope_type, scope_id), add (user_id, scope_type, scope_id))

DROP INDEX IF EXISTS rbac.uq_roles_global_code, rbac.uq_roles_org_code, rbac.idx_roles_organization;
DROP INDEX IF EXISTS rbac.uq_user_roles_global, rbac.uq_user_roles_org, rbac.idx_user_roles_org;
DROP INDEX IF EXISTS audit.idx_audit_organization;

ALTER TABLE rbac.roles            DROP COLUMN organization_id;
ALTER TABLE rbac.user_roles       DROP COLUMN organization_id;
ALTER TABLE rbac.role_delegations DROP COLUMN organization_id;   -- old unique constraint drops with it
ALTER TABLE rbac.user_data_scopes DROP COLUMN organization_id;
ALTER TABLE audit.audit_logs      DROP COLUMN organization_id;

DROP TRIGGER IF EXISTS trg_validate_user_role_scope ON rbac.user_roles;   -- optional; or keep simplified version
DROP TABLE core.user_organizations;
DROP TABLE core.organization_settings;
DROP TABLE core.organizations;
```
Constraint names above are PostgreSQL defaults — verify with `\d` on the live DB before running (TASKS P8-01). Real names as of 2026-12-11 are in §1.2. Missing from the SQL above (add in P8-01): `DROP TRIGGER trg_validate_role_delegation_scope ON rbac.role_delegations` + `DROP FUNCTION rbac.validate_role_delegation_scope()` (or keep 0002's org-free version); drop of unique `user_data_scopes_user_id_organization_id_scope_type_scope_i_key`; recreate `idx_user_data_scopes_user` on `(user_id)`. Live-only columns `rbac.roles.deleted_at/deleted_by` are unrelated to orgs — keep. Also add `DROP SCHEMA migration_archive CASCADE;` (rows archived by 0001; after that, 0001 can only be undone from a backup).

## 6. Data pre-checks (run before 0001 and again before 0005) — file: `db/checks/single_org_prechecks.sql`

```sql
-- 1. How many organizations really exist? Expect 1 in production (demo orgs only in dev).
--    D13: every row except IFSS-GROUP-00001 is test data and is deleted by migration 0001 (archived in schema migration_archive; reversible until 0005).
SELECT id, code, name, status FROM core.organizations;

-- 2. Role codes that would collide once org scope is removed
SELECT code, COUNT(*) FROM rbac.roles GROUP BY code HAVING COUNT(*) > 1;

-- 3. Users with the same role assigned in several orgs
SELECT user_id, role_id, COUNT(*) FROM rbac.user_roles GROUP BY 1,2 HAVING COUNT(*) > 1;

-- 4. Users with more than one active role (login picks one arbitrarily today).
--    D10: not allowed — every hit must be reduced to one active role before 0003 (uq_user_roles_one_active).
SELECT user_id, COUNT(*) FROM rbac.user_roles WHERE is_active GROUP BY 1 HAVING COUNT(*) > 1;

-- 5. Duplicate delegations across orgs
SELECT delegator_role_id, target_role_id, COUNT(*) FROM rbac.role_delegations GROUP BY 1,2 HAVING COUNT(*) > 1;

-- 6. Data belonging to non-company orgs (must be deleted or merged deliberately, never silently)
SELECT 'roles', COUNT(*) FROM rbac.roles r JOIN core.organizations o ON o.id = r.organization_id WHERE o.code <> :'company_code'
UNION ALL
SELECT 'user_roles', COUNT(*) FROM rbac.user_roles ur JOIN core.organizations o ON o.id = ur.organization_id WHERE o.code <> :'company_code';

-- 7. Users who would be left without any active role after the test organizations are deleted (D13).
SELECT u.id, u.email
FROM core.users u
WHERE EXISTS (SELECT 1 FROM rbac.user_roles ur WHERE ur.user_id = u.id AND ur.is_active)
  AND NOT EXISTS (
      SELECT 1 FROM rbac.user_roles ur
      LEFT JOIN core.organizations o ON o.id = ur.organization_id
      WHERE ur.user_id = u.id AND ur.is_active
        AND (ur.organization_id IS NULL OR o.code = :'company_code'));
```
Resolution for any hits is a written decision in TASKS P2-03, not an automatic script.

## 7. Target schema summary (after contract)

| Schema | Tables |
|---|---|
| core | `company_profile` (1 row), `app_settings`, `users`, `user_profiles` |
| rbac | `modules`, `permissions`, `roles` (`code` UNIQUE), `role_permissions`, `user_roles` (`UNIQUE(user_id, role_id)`), `role_delegations`, `role_permission_grants`, `role_inheritance`, `route_permissions`, `user_data_scopes` |
| auth | `sessions`, `invitations`, `password_reset_tokens`, `email_verification_tokens`, `mfa_methods` |
| audit | `audit_logs` (no org), `security_events` |

Future domain tables (buildings, gates, devices, employees, visitors, credentials, access_events) are added **without** any organization column (see `docs/Modules/008, 014, 015…`).

## 8. Conventions
UUID PK `gen_random_uuid()` (except single-row tables), `created_at/updated_at TIMESTAMPTZ DEFAULT NOW()`, snake_case, FKs explicit with `ON DELETE` behaviour, indexes for every FK used in filters, status columns as `VARCHAR + CHECK`, store token hashes only.

## 9. Backup & rollback
- Before 0001, 0004 and 0005: `pg_dump -Fc "$DATABASE_URL" > backups/pre_<migration>_<date>.dump` and test-restore into a scratch DB.
- Rollback of 0001–0003: `node scripts/migrate.mjs --down` in reverse order (0003 → 0002 → 0001). 0001's down restores the deleted rows from `migration_archive`; tested 2026-12-11 (TASKS P2-04).
- Rollback of 0004 (session revoke): none — redeploy the previous code; users log in again.
- Rollback of 0005: restore from dump only. That is why 0005 runs last, after a **2-week** soak on staging (D14).
