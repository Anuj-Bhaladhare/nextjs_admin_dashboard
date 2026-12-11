-- 0002_company_profile_expand.sql — docs/DATABASE.md §3, TASKS P2-04. Expand step: additive only.
-- Company identity (single row) and app settings (key/value). The old organization tables stay
-- untouched until the contract migration 0004. Company code IFSS-GROUP-00001 (D11), timezone
-- Asia/Kolkata (D12).

-- Company identity: exactly one row (id is always TRUE).
CREATE TABLE core.company_profile (
    id          BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    name        VARCHAR(200) NOT NULL,
    code        VARCHAR(80)  NOT NULL,
    description TEXT,
    legal_name  VARCHAR(255),
    email       VARCHAR(255),
    phone       VARCHAR(30),
    address     JSONB NOT NULL DEFAULT '{}'::jsonb,
    timezone    VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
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

-- Copy the company chosen explicitly by code — never "the first row".
-- On a database without that organization (fresh install) nothing is copied; the seed creates it.
INSERT INTO core.company_profile (name, code, description)
SELECT name, code, description
FROM core.organizations
WHERE code = 'IFSS-GROUP-00001'
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.app_settings (setting_key, setting_value)
SELECT s.setting_key, s.setting_value
FROM core.organization_settings AS s
JOIN core.organizations AS o ON o.id = s.organization_id
WHERE o.code = 'IFSS-GROUP-00001'
ON CONFLICT (setting_key) DO NOTHING;

-- down
-- Drops the new tables. Any edits made to company_profile/app_settings after 0002 are lost;
-- the original organization rows were never changed.
DROP TABLE core.app_settings;
DROP TABLE core.company_profile;
