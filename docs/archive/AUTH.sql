-- ============================================================================================
-- ARCHIVED (TASKS P9-01, 2026-12-12). Superseded by db/migrations.
-- Was src/lib/db/query/AUTH.sql: one-off manual inserts for the first admin (multi-organization). Replaced by scripts/create-super-admin.mjs. Personal data replaced by placeholders when archived.
-- The schema is defined only by db/migrations/*.sql (0000_baseline.sql + 0001–0005); reference
-- data by db/seeds/. This file still describes the old multi-organization design
-- (core.organizations, organization_id columns), which contract migration 0005 removed.
-- Do not run it and do not copy from it.
-- ============================================================================================

INSERT INTO core.users
    (first_name, last_name, username, email, mobile, password_hash)
VALUES
    ('<first_name>', '<last_name>', '<username>', '<email>', '<mobile>', '<not-a-real-hash>');


INSERT INTO core.organizations
    (name, code, description)
VALUES
    ('Indian Force Security Services', 'IFSS-GROUP-00001', 'IFSS delivers integrated security and facility management solutions that merge security personnel, technology');
    

INSERT INTO core.user_organizations
    (user_id, organization_id)
VALUES
    ('db5c8931-d63f-4cad-9987-620ae86ba3ad', '29478c66-9833-47f8-be4b-75642c5991d8');


UPDATE rbac.roles
SET organization_id = '29478c66-9833-47f8-be4b-75642c5991d8'
WHERE id = 'b10a232c-90ec-44f2-8c8d-88c0c52c6ed5';


INSERT INTO rbac.user_roles
    (user_id, role_id, organization_id , assigned_by)
VALUES
    ('db5c8931-d63f-4cad-9987-620ae86ba3ad', 'b10a232c-90ec-44f2-8c8d-88c0c52c6ed5', '29478c66-9833-47f8-be4b-75642c5991d8', 'db5c8931-d63f-4cad-9987-620ae86ba3ad');
    


INSERT INTO core.users
    (first_name, last_name, username, email, mobile, password_hash)
VALUES
    ('<first_name>', '<last_name>', '<username>', '<email>', '<mobile>', '<not-a-real-hash>');


INSERT INTO core.organizations
    (name, code, description)
VALUES
    ('Indian Force Security Services', 'IFSS-GROUP-00001', 'IFSS delivers integrated security and facility management solutions that merge security personnel, technology');
    

INSERT INTO core.user_organizations
    (user_id, organization_id)
VALUES
    ('db5c8931-d63f-4cad-9987-620ae86ba3ad', '29478c66-9833-47f8-be4b-75642c5991d8');


UPDATE rbac.roles
SET organization_id = '29478c66-9833-47f8-be4b-75642c5991d8'
WHERE id = 'b10a232c-90ec-44f2-8c8d-88c0c52c6ed5';


INSERT INTO rbac.user_roles
    (user_id, role_id, organization_id , assigned_by)
VALUES
    ('db5c8931-d63f-4cad-9987-620ae86ba3ad', 'b10a232c-90ec-44f2-8c8d-88c0c52c6ed5', '29478c66-9833-47f8-be4b-75642c5991d8', 'db5c8931-d63f-4cad-9987-620ae86ba3ad');
    
