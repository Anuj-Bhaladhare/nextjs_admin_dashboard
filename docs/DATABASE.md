# Database — single-organization schema and migration

Engine: PostgreSQL (extension `pgcrypto`). Access: raw `pg` pool (`src/lib/db/client.ts`). Schemas: `core`, `rbac`, `auth`, `audit`.

> The SQL below is a **design draft** for review. It has not been run. Do not apply anything until P0-04 (identify live schema) and P0-05 (backup) are done.

## 1. Source-of-truth problem (fix first)

| File | Notes |
|---|---|
| `docs/tables.sql` | 21 tables, no `core.user_profiles` |
| `src/lib/db/tables/RBAC_TABLES.sql` | adds `core.user_profiles` (used by `/api/users/me/profile`) |
| `src/lib/db/query/AUTH.sql`, `securegatecontrol_rbac_dummy_seed.sql` | ad-hoc queries / multi-org demo seed |

Plan: dump the live schema (`pg_dump --schema-only`) → commit as `db/migrations/0000_baseline.sql` → mark the two `.sql` files as historical (header comment pointing to `db/migrations`). From then on, **only migrations change the schema**.

## 2. Migration mechanism (D7)

```
db/
  migrations/
    0000_baseline.sql                 # snapshot of live schema (no-op on existing DB)
    0001_company_profile_expand.sql
    0002_rbac_single_org_expand.sql
    0003_single_org_contract.sql      # destructive — run only after code cut-over
  seeds/
    0001_reference_data.sql          # modules, permissions, system roles (idempotent)
    0002_dev_users.sql               # dev only
scripts/migrate.mjs                  # applies pending files in order inside a transaction,
                                     # records them in public.schema_migrations(name, applied_at)
```
`npm run db:migrate`, `npm run db:seed` scripts are added to `package.json`. The runner uses the existing `pg` dependency and `DATABASE_URL`.

## 3. Expand step — 0001 (non-destructive)

`:'company_code'` is a placeholder for the real organization's code. The seed notes in `src/app/api/admin/users/route.ts` show `IFSS-GROUP-00001` (❓ confirm against the live DB); the final migration file hardcodes the confirmed value, because the Node runner does not support psql variables.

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
    timezone    VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',   -- ❓ confirm default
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

## 4. Expand step — 0002 (make org columns optional, add single-org constraints)

```sql
-- Pre-checks (migration aborts if any returns rows): see §6.

ALTER TABLE rbac.role_delegations ALTER COLUMN organization_id DROP NOT NULL;
ALTER TABLE rbac.user_data_scopes ALTER COLUMN organization_id DROP NOT NULL;

-- Future-proof uniqueness that does not depend on organization.
CREATE UNIQUE INDEX uq_roles_code_single_org        ON rbac.roles (code);
CREATE UNIQUE INDEX uq_user_roles_single_org        ON rbac.user_roles (user_id, role_id);
CREATE UNIQUE INDEX uq_role_delegations_single_org  ON rbac.role_delegations (delegator_role_id, target_role_id);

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
After 0002, code that no longer sends `organization_id` keeps working against the old columns (nullable), and old code still works too → safe rollback window.

## 5. Contract step — 0003 (destructive; requires backup + TASKS P8-01 sign-off)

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
Constraint names above are PostgreSQL defaults — verify with `\d` on the live DB before running (TASKS P8-01).

## 6. Data pre-checks (run before 0002 and again before 0003)

```sql
-- 1. How many organizations really exist? Expect 1 in production (demo orgs only in dev).
SELECT id, code, name, status FROM core.organizations;

-- 2. Role codes that would collide once org scope is removed
SELECT code, COUNT(*) FROM rbac.roles GROUP BY code HAVING COUNT(*) > 1;

-- 3. Users with the same role assigned in several orgs
SELECT user_id, role_id, COUNT(*) FROM rbac.user_roles GROUP BY 1,2 HAVING COUNT(*) > 1;

-- 4. Users with more than one active role (login picks one arbitrarily today)
SELECT user_id, COUNT(*) FROM rbac.user_roles WHERE is_active GROUP BY 1 HAVING COUNT(*) > 1;

-- 5. Duplicate delegations across orgs
SELECT delegator_role_id, target_role_id, COUNT(*) FROM rbac.role_delegations GROUP BY 1,2 HAVING COUNT(*) > 1;

-- 6. Data belonging to non-company orgs (must be deleted or merged deliberately, never silently)
SELECT 'roles', COUNT(*) FROM rbac.roles r JOIN core.organizations o ON o.id = r.organization_id WHERE o.code <> :'company_code'
UNION ALL
SELECT 'user_roles', COUNT(*) FROM rbac.user_roles ur JOIN core.organizations o ON o.id = ur.organization_id WHERE o.code <> :'company_code';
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
- Before 0002 and 0003: `pg_dump -Fc "$DATABASE_URL" > backups/pre_<migration>_<date>.dump` and test-restore into a scratch DB.
- Rollback of 0001/0002: drop new tables/indexes, restore old trigger function (keep a `down` section in each file).
- Rollback of 0003: restore from dump only. That is why 0003 runs last, after a soak period.
