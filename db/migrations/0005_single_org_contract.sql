-- 0005_single_org_contract.sql — TASKS P8-01 (contract step, docs/DATABASE.md §5).
--
-- ██ DESTRUCTIVE – restore from backup to undo ██
--
-- Drops every organization column, the organization tables and the migration_archive schema (the rows
-- 0001 archived). After this migration 0001–0003 can no longer be rolled back with --down; the only
-- way back is restoring the backup taken right before it (docs/DATABASE.md §9).
--
-- Preconditions (owner sign-off in TASKS P8-01; D14: 2-week soak on staging first):
--   * fresh pg_dump -Fc backup, restore-tested;
--   * db/checks/single_org_prechecks.sql clean;
--   * no application code reads or writes organization_id / core.organizations / core.user_organizations
--     / core.organization_settings (P7-07 grep).
-- The guard below re-checks the data preconditions and aborts (whole migration rolls back) if one fails.
--
-- Object names verified on the dev DB with read-only pg_constraint / pg_indexes / pg_trigger queries on
-- 2026-12-12 (TASKS P8-01 notes); they match docs/DATABASE.md §1.2.
-- migrate.mjs runs the file in one transaction: either everything below happens, or nothing.

-- 1. Guard ---------------------------------------------------------------------------------------------
DO $$
DECLARE
    v_orgs INT;
    v_profiles INT;
    v_missing_settings INT;
    v_scope_dupes INT;
BEGIN
    SELECT COUNT(*) INTO v_orgs FROM core.organizations;
    IF v_orgs > 1 THEN
        RAISE EXCEPTION '0005 aborted: % rows in core.organizations (expected at most 1; run 0001 / resolve P2-03 first)', v_orgs;
    END IF;

    SELECT COUNT(*) INTO v_profiles FROM core.company_profile;
    IF v_profiles <> 1 THEN
        RAISE EXCEPTION '0005 aborted: core.company_profile has % rows (expected exactly 1; 0002 or the reference seed creates it)', v_profiles;
    END IF;

    -- Settings must already live in core.app_settings (copied by 0002); never drop them silently.
    SELECT COUNT(*) INTO v_missing_settings
    FROM core.organization_settings AS s
    WHERE NOT EXISTS (SELECT 1 FROM core.app_settings AS a WHERE a.setting_key = s.setting_key);
    IF v_missing_settings > 0 THEN
        RAISE EXCEPTION '0005 aborted: % organization_settings keys are missing from core.app_settings', v_missing_settings;
    END IF;

    -- The new unique key (user_id, scope_type, scope_id) must not collide once organization_id is gone.
    SELECT COUNT(*) INTO v_scope_dupes
    FROM (
        SELECT 1
        FROM rbac.user_data_scopes
        GROUP BY user_id, scope_type, scope_id
        HAVING COUNT(*) > 1
    ) AS d;
    IF v_scope_dupes > 0 THEN
        RAISE EXCEPTION '0005 aborted: % duplicate (user_id, scope_type, scope_id) groups in rbac.user_data_scopes', v_scope_dupes;
    END IF;
END;
$$;

-- 2. Triggers ------------------------------------------------------------------------------------------
-- Role assignment: keep the org-free check installed by 0003 (ARCHITECTURE §5 "Replace"), but the trigger
-- itself lists organization_id in UPDATE OF, so DROP COLUMN would fail on the dependency (or, with
-- CASCADE, silently drop the trigger). Recreate it without that column first.
DROP TRIGGER IF EXISTS trg_validate_user_role_scope ON rbac.user_roles;
CREATE TRIGGER trg_validate_user_role_scope
    BEFORE INSERT OR UPDATE OF user_id, role_id
    ON rbac.user_roles
    FOR EACH ROW
    EXECUTE FUNCTION rbac.validate_user_role_scope();

-- Role delegation: 0003 reduced the function to a no-op (its only job was the organization comparison);
-- the foreign keys already guarantee both roles exist. Drop trigger and function (decision D17).
DROP TRIGGER IF EXISTS trg_validate_role_delegation_scope ON rbac.role_delegations;
DROP FUNCTION IF EXISTS rbac.validate_role_delegation_scope();

-- 3. rbac.user_data_scopes: re-point from core.user_organizations to core.users -------------------------
ALTER TABLE rbac.user_data_scopes
    DROP CONSTRAINT user_data_scopes_user_id_organization_id_fkey;
ALTER TABLE rbac.user_data_scopes
    DROP CONSTRAINT user_data_scopes_user_id_organization_id_scope_type_scope_i_key;
DROP INDEX rbac.idx_user_data_scopes_user;

ALTER TABLE rbac.user_data_scopes
    DROP COLUMN organization_id;

ALTER TABLE rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;
ALTER TABLE rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_user_id_scope_type_scope_id_key
        UNIQUE (user_id, scope_type, scope_id);
CREATE INDEX idx_user_data_scopes_user
    ON rbac.user_data_scopes (user_id);

-- 4. Old organization-scoped indexes (the single-org replacements from 0003 stay:
--    uq_roles_code_single_org, uq_user_roles_single_org, uq_user_roles_one_active,
--    uq_role_delegations_single_org) -------------------------------------------------------------------
DROP INDEX rbac.uq_roles_global_code;
DROP INDEX rbac.uq_roles_org_code;
DROP INDEX rbac.idx_roles_organization;
DROP INDEX rbac.uq_user_roles_global;
DROP INDEX rbac.uq_user_roles_org;
DROP INDEX rbac.idx_user_roles_org;
DROP INDEX audit.idx_audit_organization;

-- 5. organization_id columns. Their FKs drop with them: roles_organization_id_fkey,
--    user_roles_organization_id_fkey, role_delegations_organization_id_fkey (and the unique constraint
--    role_delegations_organization_id_delegator_role_id_target_r_key), audit_logs_organization_id_fkey.
--    No CASCADE: if anything unexpected still depends on a column, the migration fails instead.
ALTER TABLE rbac.roles            DROP COLUMN organization_id;
ALTER TABLE rbac.user_roles       DROP COLUMN organization_id;
ALTER TABLE rbac.role_delegations DROP COLUMN organization_id;
ALTER TABLE audit.audit_logs      DROP COLUMN organization_id;

-- 6. Organization tables (children first; no CASCADE, so an unknown inbound FK makes this fail loudly).
DROP TABLE core.user_organizations;
DROP TABLE core.organization_settings;
DROP TABLE core.organizations;

-- 7. Rows archived by 0001 (D15). After this, 0001 can only be undone from a backup.
DROP SCHEMA migration_archive CASCADE;

-- No down section, on purpose: migrate.mjs --down refuses this file. Dropped columns, tables and the
-- archive cannot be rebuilt from this database. To undo, restore the pre-0005 backup (pg_restore) and
-- redeploy the code that matches it (docs/DATABASE.md §9).
