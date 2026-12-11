-- 0001_single_org_data_cleanup.sql — TASKS P2-03 resolutions R1–R3 (owner-approved 2026-12-11), P2-04.
--
-- R1  delete the 10 demo users user1…user10@example.test (seed test data, placeholder password hash)
-- R2  delete the global duplicate SUPER_ADMIN role (organization_id IS NULL); keep the IFSS SUPER_ADMIN
-- R3  delete the 15 test organizations (D13): every organization except IFSS-GROUP-00001
-- R4  (keep GU_AD_001, RECE_001, RECE_002) — no data change
--
-- Data-driven: rows that do not exist are skipped, so the file is a no-op on a database without demo
-- data (e.g. a fresh install). It ABORTS if it finds an organization that is neither IFSS nor in the
-- approved list, or if a user outside the demo list would lose an active role assignment.
--
-- Reversibility: before deleting, every affected row (including rows that ON DELETE CASCADE would
-- remove) is copied into schema migration_archive, and every FK value that ON DELETE SET NULL clears
-- is recorded. The "-- down" section restores all of it. The archive schema holds deleted demo data
-- (incl. session token hashes); it is dropped by the down section, or by the contract migration 0004
-- after the soak period. Once migration_archive is dropped, this step can only be undone from a backup.

-- ---------------------------------------------------------------- selection
CREATE TEMP TABLE _cleanup_orgs ON COMMIT DROP AS
SELECT id
FROM core.organizations
WHERE code IN (
    'ACME001', 'ANUJ-002', 'ANUJ-003', 'GST-CODE-01', 'GST-CODE-1',
    'ORG-001', 'ORG-002', 'ORG-003', 'ORG-004', 'ORG-005',
    'ORG-006', 'ORG-007', 'ORG-008', 'ORG-009', 'ORG-010'
);

CREATE TEMP TABLE _cleanup_users ON COMMIT DROP AS
SELECT id
FROM core.users
WHERE lower(email) IN (
    'user1@example.test', 'user2@example.test', 'user3@example.test', 'user4@example.test',
    'user5@example.test', 'user6@example.test', 'user7@example.test', 'user8@example.test',
    'user9@example.test', 'user10@example.test'
);

-- Roles owned by the test organizations + the global SUPER_ADMIN duplicate (only when the IFSS one exists).
CREATE TEMP TABLE _cleanup_roles ON COMMIT DROP AS
SELECT id
FROM rbac.roles
WHERE organization_id IN (SELECT id FROM _cleanup_orgs)
   OR (code = 'SUPER_ADMIN'
       AND organization_id IS NULL
       AND EXISTS (
           SELECT 1
           FROM rbac.roles AS ifss_role
           JOIN core.organizations AS o ON o.id = ifss_role.organization_id
           WHERE ifss_role.code = 'SUPER_ADMIN'
             AND o.code = 'IFSS-GROUP-00001'));

-- ---------------------------------------------------------------- guards
DO $$
DECLARE
    v_unexpected TEXT;
    v_losers TEXT;
BEGIN
    SELECT string_agg(code, ', ' ORDER BY code)
    INTO v_unexpected
    FROM core.organizations
    WHERE code <> 'IFSS-GROUP-00001'
      AND id NOT IN (SELECT id FROM _cleanup_orgs);

    IF v_unexpected IS NOT NULL THEN
        RAISE EXCEPTION '0001: unexpected organizations not covered by the approved cleanup: %', v_unexpected;
    END IF;

    SELECT string_agg(DISTINCT ur.user_id::TEXT, ', ')
    INTO v_losers
    FROM rbac.user_roles AS ur
    WHERE ur.is_active
      AND ur.user_id NOT IN (SELECT id FROM _cleanup_users)
      AND (ur.role_id IN (SELECT id FROM _cleanup_roles)
           OR ur.organization_id IN (SELECT id FROM _cleanup_orgs));

    IF v_losers IS NOT NULL THEN
        RAISE EXCEPTION '0001: these non-demo users would lose an active role assignment: %', v_losers;
    END IF;
END;
$$;

-- ---------------------------------------------------------------- archive (rows to delete)
CREATE SCHEMA migration_archive;

CREATE TABLE migration_archive.m0001_organizations AS
SELECT * FROM core.organizations WHERE id IN (SELECT id FROM _cleanup_orgs);

CREATE TABLE migration_archive.m0001_organization_settings AS
SELECT * FROM core.organization_settings WHERE organization_id IN (SELECT id FROM _cleanup_orgs);

CREATE TABLE migration_archive.m0001_users AS
SELECT * FROM core.users WHERE id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_user_profiles AS
SELECT * FROM core.user_profiles WHERE user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_user_organizations AS
SELECT * FROM core.user_organizations
WHERE organization_id IN (SELECT id FROM _cleanup_orgs)
   OR user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_user_data_scopes AS
SELECT * FROM rbac.user_data_scopes
WHERE (user_id, organization_id) IN (
    SELECT user_id, organization_id FROM migration_archive.m0001_user_organizations);

CREATE TABLE migration_archive.m0001_roles AS
SELECT * FROM rbac.roles WHERE id IN (SELECT id FROM _cleanup_roles);

CREATE TABLE migration_archive.m0001_role_permissions AS
SELECT * FROM rbac.role_permissions WHERE role_id IN (SELECT id FROM _cleanup_roles);

CREATE TABLE migration_archive.m0001_user_roles AS
SELECT * FROM rbac.user_roles
WHERE role_id IN (SELECT id FROM _cleanup_roles)
   OR organization_id IN (SELECT id FROM _cleanup_orgs)
   OR user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_role_delegations AS
SELECT * FROM rbac.role_delegations
WHERE organization_id IN (SELECT id FROM _cleanup_orgs)
   OR delegator_role_id IN (SELECT id FROM _cleanup_roles)
   OR target_role_id IN (SELECT id FROM _cleanup_roles);

CREATE TABLE migration_archive.m0001_role_permission_grants AS
SELECT * FROM rbac.role_permission_grants
WHERE delegator_role_id IN (SELECT id FROM _cleanup_roles)
   OR target_role_id IN (SELECT id FROM _cleanup_roles);

CREATE TABLE migration_archive.m0001_role_inheritance AS
SELECT * FROM rbac.role_inheritance
WHERE parent_role_id IN (SELECT id FROM _cleanup_roles)
   OR child_role_id IN (SELECT id FROM _cleanup_roles);

CREATE TABLE migration_archive.m0001_sessions AS
SELECT * FROM auth.sessions WHERE user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_invitations AS
SELECT * FROM auth.invitations WHERE user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_password_reset_tokens AS
SELECT * FROM auth.password_reset_tokens WHERE user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_email_verification_tokens AS
SELECT * FROM auth.email_verification_tokens WHERE user_id IN (SELECT id FROM _cleanup_users);

CREATE TABLE migration_archive.m0001_mfa_methods AS
SELECT * FROM auth.mfa_methods WHERE user_id IN (SELECT id FROM _cleanup_users);

-- ---------------------------------------------------------------- archive (values ON DELETE SET NULL will clear)
CREATE TABLE migration_archive.m0001_set_null (
    table_name  TEXT NOT NULL,
    row_id      UUID NOT NULL,
    column_name TEXT NOT NULL,
    old_value   UUID NOT NULL
);

INSERT INTO migration_archive.m0001_set_null (table_name, row_id, column_name, old_value)
SELECT 'audit.audit_logs', id, 'organization_id', organization_id FROM audit.audit_logs WHERE organization_id IN (SELECT id FROM _cleanup_orgs)
UNION ALL SELECT 'audit.audit_logs', id, 'actor_id', actor_id FROM audit.audit_logs WHERE actor_id IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'audit.security_events', id, 'user_id', user_id FROM audit.security_events WHERE user_id IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'auth.invitations', id, 'created_by', created_by FROM auth.invitations WHERE created_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'core.users', id, 'created_by', created_by FROM core.users WHERE created_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'core.users', id, 'updated_by', updated_by FROM core.users WHERE updated_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.roles', id, 'created_by', created_by FROM rbac.roles WHERE created_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.roles', id, 'updated_by', updated_by FROM rbac.roles WHERE updated_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.role_permissions', id, 'granted_by', granted_by FROM rbac.role_permissions WHERE granted_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.user_roles', id, 'assigned_by', assigned_by FROM rbac.user_roles WHERE assigned_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.role_delegations', id, 'created_by', created_by FROM rbac.role_delegations WHERE created_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.role_permission_grants', id, 'granted_by', granted_by FROM rbac.role_permission_grants WHERE granted_by IN (SELECT id FROM _cleanup_users)
UNION ALL SELECT 'rbac.user_data_scopes', id, 'assigned_by', assigned_by FROM rbac.user_data_scopes WHERE assigned_by IN (SELECT id FROM _cleanup_users);

-- ---------------------------------------------------------------- delete (children first; nothing left for CASCADE)
DELETE FROM rbac.user_data_scopes WHERE id IN (SELECT id FROM migration_archive.m0001_user_data_scopes);
DELETE FROM rbac.user_roles WHERE id IN (SELECT id FROM migration_archive.m0001_user_roles);
DELETE FROM rbac.role_inheritance WHERE id IN (SELECT id FROM migration_archive.m0001_role_inheritance);
DELETE FROM rbac.role_permission_grants WHERE id IN (SELECT id FROM migration_archive.m0001_role_permission_grants);
DELETE FROM rbac.role_delegations WHERE id IN (SELECT id FROM migration_archive.m0001_role_delegations);
DELETE FROM rbac.role_permissions WHERE id IN (SELECT id FROM migration_archive.m0001_role_permissions);
DELETE FROM rbac.roles WHERE id IN (SELECT id FROM migration_archive.m0001_roles);
DELETE FROM core.organization_settings WHERE id IN (SELECT id FROM migration_archive.m0001_organization_settings);
DELETE FROM core.user_organizations WHERE id IN (SELECT id FROM migration_archive.m0001_user_organizations);
DELETE FROM auth.sessions WHERE id IN (SELECT id FROM migration_archive.m0001_sessions);
DELETE FROM auth.invitations WHERE id IN (SELECT id FROM migration_archive.m0001_invitations);
DELETE FROM auth.password_reset_tokens WHERE id IN (SELECT id FROM migration_archive.m0001_password_reset_tokens);
DELETE FROM auth.email_verification_tokens WHERE id IN (SELECT id FROM migration_archive.m0001_email_verification_tokens);
DELETE FROM auth.mfa_methods WHERE id IN (SELECT id FROM migration_archive.m0001_mfa_methods);
DELETE FROM core.user_profiles WHERE user_id IN (SELECT user_id FROM migration_archive.m0001_user_profiles);
-- SET NULL actions fire here for surviving rows (recorded in m0001_set_null above).
DELETE FROM core.users WHERE id IN (SELECT id FROM migration_archive.m0001_users);
DELETE FROM core.organizations WHERE id IN (SELECT id FROM migration_archive.m0001_organizations);

-- down
-- Restores every archived row and every cleared FK value, then drops migration_archive.
-- Requires migration_archive (dropped by 0004): after that, restore from backup instead.
-- The scope triggers are disabled while restoring, because memberships/roles may have changed
-- status since the rows were first inserted; the rows are restored exactly as they were.

ALTER TABLE rbac.user_roles DISABLE TRIGGER trg_validate_user_role_scope;
ALTER TABLE rbac.role_delegations DISABLE TRIGGER trg_validate_role_delegation_scope;

INSERT INTO core.organizations SELECT * FROM migration_archive.m0001_organizations;

-- users may reference each other (created_by/updated_by): insert without those, then set them.
CREATE TEMP TABLE _restore_users ON COMMIT DROP AS SELECT * FROM migration_archive.m0001_users;
UPDATE _restore_users SET created_by = NULL, updated_by = NULL;
INSERT INTO core.users SELECT * FROM _restore_users;
UPDATE core.users AS u
SET created_by = a.created_by,
    updated_by = a.updated_by
FROM migration_archive.m0001_users AS a
WHERE u.id = a.id;

INSERT INTO core.user_profiles SELECT * FROM migration_archive.m0001_user_profiles;
INSERT INTO core.user_organizations SELECT * FROM migration_archive.m0001_user_organizations;
INSERT INTO core.organization_settings SELECT * FROM migration_archive.m0001_organization_settings;
INSERT INTO rbac.roles SELECT * FROM migration_archive.m0001_roles;
INSERT INTO rbac.role_permissions SELECT * FROM migration_archive.m0001_role_permissions;
INSERT INTO rbac.role_inheritance SELECT * FROM migration_archive.m0001_role_inheritance;
INSERT INTO rbac.role_permission_grants SELECT * FROM migration_archive.m0001_role_permission_grants;
INSERT INTO rbac.role_delegations SELECT * FROM migration_archive.m0001_role_delegations;
INSERT INTO rbac.user_roles SELECT * FROM migration_archive.m0001_user_roles;
INSERT INTO rbac.user_data_scopes SELECT * FROM migration_archive.m0001_user_data_scopes;
INSERT INTO auth.sessions SELECT * FROM migration_archive.m0001_sessions;
INSERT INTO auth.invitations SELECT * FROM migration_archive.m0001_invitations;
INSERT INTO auth.password_reset_tokens SELECT * FROM migration_archive.m0001_password_reset_tokens;
INSERT INTO auth.email_verification_tokens SELECT * FROM migration_archive.m0001_email_verification_tokens;
INSERT INTO auth.mfa_methods SELECT * FROM migration_archive.m0001_mfa_methods;

-- Put back the FK values that ON DELETE SET NULL cleared on surviving rows.
UPDATE audit.audit_logs AS t SET organization_id = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'audit.audit_logs' AND s.column_name = 'organization_id' AND t.id = s.row_id;
UPDATE audit.audit_logs AS t SET actor_id = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'audit.audit_logs' AND s.column_name = 'actor_id' AND t.id = s.row_id;
UPDATE audit.security_events AS t SET user_id = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'audit.security_events' AND s.column_name = 'user_id' AND t.id = s.row_id;
UPDATE auth.invitations AS t SET created_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'auth.invitations' AND s.column_name = 'created_by' AND t.id = s.row_id;
UPDATE core.users AS t SET created_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'core.users' AND s.column_name = 'created_by' AND t.id = s.row_id;
UPDATE core.users AS t SET updated_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'core.users' AND s.column_name = 'updated_by' AND t.id = s.row_id;
UPDATE rbac.roles AS t SET created_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.roles' AND s.column_name = 'created_by' AND t.id = s.row_id;
UPDATE rbac.roles AS t SET updated_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.roles' AND s.column_name = 'updated_by' AND t.id = s.row_id;
UPDATE rbac.role_permissions AS t SET granted_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.role_permissions' AND s.column_name = 'granted_by' AND t.id = s.row_id;
UPDATE rbac.user_roles AS t SET assigned_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.user_roles' AND s.column_name = 'assigned_by' AND t.id = s.row_id;
UPDATE rbac.role_delegations AS t SET created_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.role_delegations' AND s.column_name = 'created_by' AND t.id = s.row_id;
UPDATE rbac.role_permission_grants AS t SET granted_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.role_permission_grants' AND s.column_name = 'granted_by' AND t.id = s.row_id;
UPDATE rbac.user_data_scopes AS t SET assigned_by = s.old_value FROM migration_archive.m0001_set_null AS s WHERE s.table_name = 'rbac.user_data_scopes' AND s.column_name = 'assigned_by' AND t.id = s.row_id;

ALTER TABLE rbac.user_roles ENABLE TRIGGER trg_validate_user_role_scope;
ALTER TABLE rbac.role_delegations ENABLE TRIGGER trg_validate_role_delegation_scope;

DROP SCHEMA migration_archive CASCADE;
