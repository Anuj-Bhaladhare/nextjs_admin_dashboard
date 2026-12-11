-- Single-organization data pre-checks (docs/DATABASE.md §6, TASKS P2-02).
-- Run before 0002 and again before 0003. READ ONLY: the transaction is read-only and rolled back.
--   psql "$DATABASE_URL" -X -f db/checks/single_org_prechecks.sql
-- Company code: IFSS-GROUP-00001 (decision D11, docs/ARCHITECTURE.md §6).
-- Any rows returned (except check 1's single company row) need a written resolution in TASKS P2-03.

BEGIN TRANSACTION READ ONLY;

\echo '== 1. Organizations (expect only IFSS-GROUP-00001 in production; D13: all others are test data)'
SELECT id, code, name, status
FROM core.organizations
ORDER BY code;

\echo '== 2. Role codes that would collide once org scope is removed'
SELECT code, COUNT(*)
FROM rbac.roles
GROUP BY code
HAVING COUNT(*) > 1
ORDER BY code;

\echo '== 3. Users with the same role assigned in several orgs'
SELECT user_id, role_id, COUNT(*)
FROM rbac.user_roles
GROUP BY 1, 2
HAVING COUNT(*) > 1
ORDER BY 1, 2;

\echo '== 4. Users with more than one active role (D10: must be reduced to one before 0002)'
SELECT user_id, COUNT(*)
FROM rbac.user_roles
WHERE is_active
GROUP BY 1
HAVING COUNT(*) > 1
ORDER BY 1;

\echo '== 5. Duplicate delegations across orgs'
SELECT delegator_role_id, target_role_id, COUNT(*)
FROM rbac.role_delegations
GROUP BY 1, 2
HAVING COUNT(*) > 1
ORDER BY 1, 2;

\echo '== 6. Data belonging to non-company orgs'
SELECT 'roles', COUNT(*)
FROM rbac.roles r
JOIN core.organizations o ON o.id = r.organization_id
WHERE o.code <> 'IFSS-GROUP-00001'
UNION ALL
SELECT 'user_roles', COUNT(*)
FROM rbac.user_roles ur
JOIN core.organizations o ON o.id = ur.organization_id
WHERE o.code <> 'IFSS-GROUP-00001';

\echo '== 7. Users left without any active role after the test organizations are deleted (D13)'
SELECT u.id, u.email
FROM core.users u
WHERE EXISTS (
          SELECT 1
          FROM rbac.user_roles ur
          WHERE ur.user_id = u.id
            AND ur.is_active)
  AND NOT EXISTS (
          SELECT 1
          FROM rbac.user_roles ur
          LEFT JOIN core.organizations o ON o.id = ur.organization_id
          WHERE ur.user_id = u.id
            AND ur.is_active
            AND (ur.organization_id IS NULL OR o.code = 'IFSS-GROUP-00001'))
ORDER BY u.email;

ROLLBACK;
