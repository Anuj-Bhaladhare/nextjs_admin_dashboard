-- 0001_reference_data.sql — TASKS P2-05, docs/ARCHITECTURE.md §8 "Permission codes".
-- Reference data for every environment: company profile row (fresh install only), modules, permission
-- codes, system roles, sample operational roles and their default permissions. No organizations.
-- Idempotent: safe to run on every `npm run db:seed`. Requires migrations 0000–0003.
--
-- Ownership rules (what a re-run changes):
--   modules, permissions     seed-owned: name/description/sort order/module are updated to these values.
--   roles                    created if missing (by code); existing roles are never modified.
--   SUPER_ADMIN permissions  always every permission (new permission codes are granted on re-run).
--   ADMIN permissions        every permission except the system-level list below (granted on re-run).
--   operational roles        default permissions only when the role is created by this run, so later
--                            changes made by administrators are not undone.
-- Nothing is ever deleted or revoked by this file. Legacy codes in older databases (users.view,
-- DEMO_VIEW_n, …) are left alone; they are removed in a later task.

-- ---------------------------------------------------------------- company profile
-- Fresh install only: migration 0002 copies the company from core.organizations when it exists.
-- An existing row (possibly edited by an administrator) is never changed. D11 / D12.
INSERT INTO core.company_profile (name, code, timezone)
VALUES ('Indian Force Security Services', 'IFSS-GROUP-00001', 'Asia/Kolkata')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- modules
CREATE TEMP TABLE _seed_modules (code, name, description, icon, sort_order) ON COMMIT DROP AS
VALUES
    -- Operations
    ('DASHBOARD',         'Dashboard',                    'Building overview, entries/exits, occupancy, gate and device status', 'dashboard', 10),
    ('LIVE_MONITORING',   'Live Monitoring',              'Live gate status, access activity, device connection status',        'monitor',   20),
    ('EMPLOYEE_ACCESS',   'Employee Access',              'Employee RFID/fingerprint authentication and access history',         'badge',     30),
    ('VISITORS',          'Visitor Management',           'Visitor registration, approval, check-in and check-out',              'visitor',   40),
    ('GATE_CONTROL',      'Gate Control',                 'Manual gate open/close commands and their status',                    'gate',      50),
    ('ACCESS_LOGS',       'Access Logs',                  'Employee and visitor access records',                                 'list',      60),
    ('REPORTS',           'Reports',                      'Attendance, visitor, gate activity and failed-access reports',        'report',    70),
    -- Administration
    ('BUILDINGS',         'Building Management',          'Buildings and their access configuration',                            'building',  110),
    ('COMPANY',           'Company Settings',             'Company profile (core.company_profile)',                              'company',   120),
    ('EMPLOYEES',         'Employee Management',          'Employee profiles, departments and designations',                     'employees', 130),
    ('CREDENTIALS',       'Credential Management',        'RFID cards and fingerprint registration',                             'key',       140),
    ('USERS',             'User Management',              'Login accounts of administrators and operational users',              'users',     150),
    ('RBAC',              'Role & Permission Management', 'Roles, permissions, modules, delegations and grants',                 'shield',    160),
    ('GATES',             'Gate Management',              'Gate names, locations, directions and controllers',                   'gate',      170),
    ('DEVICES',           'Device Management',            'ESP32 controllers: registration and connection status',               'device',    180),
    ('AUDIT_LOGS',        'Audit Logs',                   'Administrative changes, user actions, gate commands, security events', 'audit',    190),
    ('SETTINGS',          'System Settings',              'Application settings (core.app_settings)',                            'settings',  200);

INSERT INTO rbac.modules (code, name, description, icon, sort_order, is_active)
SELECT code, name, description, icon, sort_order, TRUE
FROM _seed_modules
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();

-- ---------------------------------------------------------------- permissions
-- is_system_level = TRUE → SUPER_ADMIN only (ADMIN does not get it by default).
CREATE TEMP TABLE _seed_permissions (module_code, code, name, is_system_level) ON COMMIT DROP AS
VALUES
    ('DASHBOARD',       'dashboard.read',                   'View dashboard',                              FALSE),

    ('LIVE_MONITORING', 'live_monitoring.read',             'View live monitoring',                        FALSE),

    ('EMPLOYEE_ACCESS', 'employee_access.read',             'View employee access history',                FALSE),

    ('VISITORS',        'visitors.read',                    'View visitors',                               FALSE),
    ('VISITORS',        'visitors.create',                  'Register visitors',                           FALSE),
    ('VISITORS',        'visitors.update',                  'Update visitors',                             FALSE),
    ('VISITORS',        'visitors.delete',                  'Delete visitors',                             FALSE),
    ('VISITORS',        'visitors.approve',                 'Approve visits',                              FALSE),
    ('VISITORS',        'visitors.check_in',                'Check visitors in',                           FALSE),
    ('VISITORS',        'visitors.check_out',               'Check visitors out',                          FALSE),

    ('GATE_CONTROL',    'gate.status.read',                 'View gate status and command history',        FALSE),
    ('GATE_CONTROL',    'gate.control',                     'Send gate/device commands (MQTT)',            FALSE),

    ('ACCESS_LOGS',     'access_logs.read',                 'View access logs',                            FALSE),
    ('ACCESS_LOGS',     'access_logs.export',               'Export access logs',                          FALSE),

    ('REPORTS',         'reports.read',                     'View reports',                                FALSE),
    ('REPORTS',         'reports.export',                   'Export reports',                              FALSE),

    ('BUILDINGS',       'buildings.read',                   'View buildings',                              FALSE),
    ('BUILDINGS',       'buildings.create',                 'Create buildings',                            FALSE),
    ('BUILDINGS',       'buildings.update',                 'Update buildings',                            FALSE),
    ('BUILDINGS',       'buildings.delete',                 'Delete buildings',                            FALSE),

    ('COMPANY',         'company.read',                     'View company profile',                        FALSE),
    ('COMPANY',         'company.update',                   'Update company profile',                      TRUE),

    ('EMPLOYEES',       'employees.read',                   'View employees',                              FALSE),
    ('EMPLOYEES',       'employees.create',                 'Create employees',                            FALSE),
    ('EMPLOYEES',       'employees.update',                 'Update employees',                            FALSE),
    ('EMPLOYEES',       'employees.delete',                 'Delete employees',                            FALSE),

    ('CREDENTIALS',     'credentials.read',                 'View credentials',                            FALSE),
    ('CREDENTIALS',     'credentials.create',               'Issue credentials (RFID / fingerprint)',      FALSE),
    ('CREDENTIALS',     'credentials.update',               'Update credentials',                          FALSE),
    ('CREDENTIALS',     'credentials.delete',               'Revoke / delete credentials',                 FALSE),

    ('USERS',           'users.read',                       'List and view users',                         FALSE),
    ('USERS',           'users.create',                     'Create users',                                FALSE),
    ('USERS',           'users.update',                     'Update user details',                         FALSE),
    ('USERS',           'users.delete',                     'Delete / anonymize users',                    FALSE),
    ('USERS',           'users.status.update',              'Change account status',                       FALSE),
    ('USERS',           'users.activate',                   'Activate accounts',                           FALSE),
    ('USERS',           'users.suspend',                    'Suspend accounts',                            FALSE),
    ('USERS',           'users.disable',                    'Disable accounts',                            FALSE),
    ('USERS',           'users.unlock',                     'Unlock locked accounts',                      FALSE),
    ('USERS',           'users.email.resend',               'Resend verification / setup email',           FALSE),
    ('USERS',           'users.password.reset',             'Start a password reset for a user',           FALSE),
    ('USERS',           'users.profile.read',               'View user profiles',                          FALSE),
    ('USERS',           'users.profile.update',             'Update user profiles',                        FALSE),
    ('USERS',           'users.sessions.read',              'View user sessions',                          FALSE),
    ('USERS',           'users.sessions.revoke',            'Revoke user sessions',                        FALSE),
    ('USERS',           'users.activity.read',              'View user activity',                          FALSE),
    ('USERS',           'users.audit.read',                 'View user audit records',                     FALSE),
    ('USERS',           'users.export',                     'Export users',                                FALSE),

    ('RBAC',            'rbac.roles.read',                  'View roles',                                  FALSE),
    ('RBAC',            'rbac.roles.create',                'Create roles',                                FALSE),
    ('RBAC',            'rbac.roles.update',                'Update roles',                                FALSE),
    ('RBAC',            'rbac.roles.delete',                'Delete roles',                                FALSE),
    ('RBAC',            'rbac.roles.assign',                'Assign roles to users',                       FALSE),
    ('RBAC',            'rbac.role_permissions.update',     'Change the permissions of a role',            FALSE),
    ('RBAC',            'rbac.permissions.read',            'View permission catalog',                     FALSE),
    ('RBAC',            'rbac.permissions.create',          'Create permission codes',                     TRUE),
    ('RBAC',            'rbac.permissions.update',          'Update permission codes',                     TRUE),
    ('RBAC',            'rbac.permissions.delete',          'Delete permission codes',                     TRUE),
    ('RBAC',            'rbac.modules.read',                'View modules',                                FALSE),
    ('RBAC',            'rbac.modules.create',              'Create modules',                              TRUE),
    ('RBAC',            'rbac.modules.update',              'Update modules',                              TRUE),
    ('RBAC',            'rbac.modules.delete',              'Delete modules',                              TRUE),
    ('RBAC',            'rbac.role_inheritance.read',       'View role inheritance',                       FALSE),
    ('RBAC',            'rbac.role_inheritance.create',     'Create role inheritance',                     TRUE),
    ('RBAC',            'rbac.role_inheritance.update',     'Update role inheritance',                     TRUE),
    ('RBAC',            'rbac.role_inheritance.delete',     'Delete role inheritance',                     TRUE),
    ('RBAC',            'rbac.delegations.read',            'View role delegations',                       FALSE),
    ('RBAC',            'rbac.delegations.create',          'Create role delegations',                     TRUE),
    ('RBAC',            'rbac.delegations.update',          'Update role delegations',                     TRUE),
    ('RBAC',            'rbac.delegations.delete',          'Delete role delegations',                     TRUE),
    ('RBAC',            'rbac.permission_grants.read',      'View permission grants',                      FALSE),
    ('RBAC',            'rbac.permission_grants.create',    'Create permission grants',                    TRUE),
    ('RBAC',            'rbac.permission_grants.update',    'Update permission grants',                    TRUE),
    ('RBAC',            'rbac.permission_grants.delete',    'Delete permission grants',                    TRUE),

    ('GATES',           'gates.read',                       'View gates',                                  FALSE),
    ('GATES',           'gates.create',                     'Create gates',                                FALSE),
    ('GATES',           'gates.update',                     'Update gates',                                FALSE),
    ('GATES',           'gates.delete',                     'Delete gates',                                FALSE),

    ('DEVICES',         'devices.read',                     'View devices',                                FALSE),
    ('DEVICES',         'devices.create',                   'Register devices',                            FALSE),
    ('DEVICES',         'devices.update',                   'Update devices',                              FALSE),
    ('DEVICES',         'devices.delete',                   'Delete devices',                              FALSE),

    ('AUDIT_LOGS',      'audit_logs.read',                  'View audit logs',                             FALSE),
    ('AUDIT_LOGS',      'audit_logs.export',                'Export audit logs',                           FALSE),

    ('SETTINGS',        'settings.read',                    'View system settings',                        FALSE),
    ('SETTINGS',        'settings.update',                  'Update system settings',                      TRUE);

INSERT INTO rbac.permissions (module_id, code, name, is_active)
SELECT m.id, p.code, p.name, TRUE
FROM _seed_permissions AS p
JOIN rbac.modules AS m ON m.code = p.module_code
ON CONFLICT (code) DO UPDATE
SET module_id = EXCLUDED.module_id,
    name = EXCLUDED.name,
    updated_at = NOW();

-- ---------------------------------------------------------------- roles
-- Names "SUPER ADMIN" / "ADMIN" match the name checks in the current code (rbac/_lib.ts isSuperAdmin /
-- isAdmin read roles.name). Authorization switches to role codes in P4; names stay display text after that.
CREATE TEMP TABLE _seed_roles (code, name, description, is_system) ON COMMIT DROP AS
VALUES
    ('SUPER_ADMIN',         'SUPER ADMIN',         'System owner: every permission',                           TRUE),
    ('ADMIN',               'ADMIN',               'Day-to-day administrator, limited by grants/delegations',  TRUE),
    ('SUPERVISOR',          'Supervisor',          'Supervises guards and reviews gate/visitor activity',      FALSE),
    ('GUARD',               'Guard',               'Operates assigned gates and registers visitors',           FALSE),
    ('DATA_ENTRY_OPERATOR', 'Data Entry Operator', 'Maintains employee and visitor records',                   FALSE);

CREATE TEMP TABLE _seed_new_roles ON COMMIT DROP AS
WITH inserted AS (
    INSERT INTO rbac.roles (code, name, description, role_type, is_system, is_active)
    SELECT code, name, description, CASE WHEN is_system THEN 'SYSTEM' ELSE 'CUSTOM' END, is_system, TRUE
    FROM _seed_roles
    ON CONFLICT (code) DO NOTHING
    RETURNING id, code
)
SELECT id, code FROM inserted;

-- ---------------------------------------------------------------- role permissions
-- SUPER_ADMIN: every active permission (also legacy ones in older databases).
INSERT INTO rbac.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM rbac.roles AS r
CROSS JOIN rbac.permissions AS p
WHERE r.code = 'SUPER_ADMIN'
  AND p.is_active
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ADMIN: every seeded permission except the system-level ones.
INSERT INTO rbac.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM rbac.roles AS r
JOIN _seed_permissions AS sp ON NOT sp.is_system_level
JOIN rbac.permissions AS p ON p.code = sp.code
WHERE r.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Operational roles: defaults only for roles created in this run.
INSERT INTO rbac.role_permissions (role_id, permission_id)
SELECT nr.id, p.id
FROM _seed_new_roles AS nr
JOIN (
    VALUES
        ('GUARD', 'dashboard.read'), ('GUARD', 'live_monitoring.read'), ('GUARD', 'employee_access.read'),
        ('GUARD', 'visitors.read'), ('GUARD', 'visitors.create'), ('GUARD', 'visitors.check_in'),
        ('GUARD', 'visitors.check_out'), ('GUARD', 'gate.status.read'), ('GUARD', 'gate.control'),
        ('GUARD', 'access_logs.read'),

        ('SUPERVISOR', 'dashboard.read'), ('SUPERVISOR', 'live_monitoring.read'), ('SUPERVISOR', 'employee_access.read'),
        ('SUPERVISOR', 'visitors.read'), ('SUPERVISOR', 'visitors.create'), ('SUPERVISOR', 'visitors.update'),
        ('SUPERVISOR', 'visitors.approve'), ('SUPERVISOR', 'visitors.check_in'), ('SUPERVISOR', 'visitors.check_out'),
        ('SUPERVISOR', 'gate.status.read'), ('SUPERVISOR', 'gate.control'), ('SUPERVISOR', 'access_logs.read'),
        ('SUPERVISOR', 'access_logs.export'), ('SUPERVISOR', 'reports.read'), ('SUPERVISOR', 'reports.export'),
        ('SUPERVISOR', 'employees.read'), ('SUPERVISOR', 'gates.read'), ('SUPERVISOR', 'devices.read'),

        ('DATA_ENTRY_OPERATOR', 'dashboard.read'), ('DATA_ENTRY_OPERATOR', 'employees.read'),
        ('DATA_ENTRY_OPERATOR', 'employees.create'), ('DATA_ENTRY_OPERATOR', 'employees.update'),
        ('DATA_ENTRY_OPERATOR', 'visitors.read'), ('DATA_ENTRY_OPERATOR', 'visitors.create'),
        ('DATA_ENTRY_OPERATOR', 'visitors.update'), ('DATA_ENTRY_OPERATOR', 'credentials.read')
) AS d (role_code, permission_code) ON d.role_code = nr.code
JOIN rbac.permissions AS p ON p.code = d.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Fail loudly if a seeded permission did not resolve to a module (typo in a module_code).
DO $$
DECLARE
    v_missing TEXT;
BEGIN
    SELECT string_agg(sp.code, ', ')
    INTO v_missing
    FROM _seed_permissions AS sp
    WHERE NOT EXISTS (SELECT 1 FROM rbac.permissions AS p WHERE p.code = sp.code);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION '0001_reference_data: permissions not created (unknown module?): %', v_missing;
    END IF;
END;
$$;
