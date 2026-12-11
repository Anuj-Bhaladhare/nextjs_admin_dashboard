-- 0003_rbac_single_org_expand.sql — docs/DATABASE.md §4 (+ §1.1 trigger gap), TASKS P2-04. Expand step.
-- Makes organization columns optional and adds organization-free constraints, so code that stops
-- sending organization_id works, while code that still sends it keeps working (rollback window).
-- Requires 0001 (removes the duplicate SUPER_ADMIN code and the multi-org rows).

ALTER TABLE rbac.role_delegations ALTER COLUMN organization_id DROP NOT NULL;
ALTER TABLE rbac.user_data_scopes ALTER COLUMN organization_id DROP NOT NULL;

-- Uniqueness that does not depend on organization.
CREATE UNIQUE INDEX uq_roles_code_single_org ON rbac.roles (code);
CREATE UNIQUE INDEX uq_user_roles_single_org ON rbac.user_roles (user_id, role_id);
CREATE UNIQUE INDEX uq_role_delegations_single_org ON rbac.role_delegations (delegator_role_id, target_role_id);

-- D10: at most one active role per user.
CREATE UNIQUE INDEX uq_user_roles_one_active ON rbac.user_roles (user_id) WHERE is_active;

-- Role assignment: stop requiring organization scope / membership; the role must exist and be active.
CREATE OR REPLACE FUNCTION rbac.validate_user_role_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM rbac.roles WHERE id = NEW.role_id AND is_active) THEN
        RAISE EXCEPTION 'Role does not exist or is inactive';
    END IF;
    RETURN NEW;
END;
$$;

-- Role delegation (live-only trigger found in P0-04): drop the organization comparison, which would
-- reject delegations with organization_id = NULL. The roles' existence is guaranteed by the FKs.
CREATE OR REPLACE FUNCTION rbac.validate_role_delegation_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN NEW;
END;
$$;

-- down
-- Restores the original trigger functions (verbatim from 0000_baseline.sql), drops the new indexes and
-- makes the two columns NOT NULL again. The SET NOT NULL steps fail if rows with organization_id NULL
-- were written after 0003; fix or delete those rows first.

CREATE OR REPLACE FUNCTION rbac.validate_role_delegation_scope() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_delegator_org UUID;
    v_target_org UUID;
BEGIN
    SELECT organization_id
    INTO v_delegator_org
    FROM rbac.roles
    WHERE id = NEW.delegator_role_id;

    SELECT organization_id
    INTO v_target_org
    FROM rbac.roles
    WHERE id = NEW.target_role_id;

    IF v_delegator_org IS DISTINCT FROM NEW.organization_id
       OR v_target_org IS DISTINCT FROM NEW.organization_id THEN

        RAISE EXCEPTION
            'Delegator and target roles must belong to the delegation organization';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION rbac.validate_user_role_scope() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_role_organization_id UUID;
    v_membership_status VARCHAR(20);
BEGIN
    SELECT organization_id
    INTO v_role_organization_id
    FROM rbac.roles
    WHERE id = NEW.role_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Role does not exist or is inactive';
    END IF;

    IF v_role_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION
            'Role organization scope does not match assignment scope';
    END IF;

    IF NEW.organization_id IS NOT NULL THEN
        SELECT membership_status
        INTO v_membership_status
        FROM core.user_organizations
        WHERE user_id = NEW.user_id
          AND organization_id = NEW.organization_id;

        IF NOT FOUND OR v_membership_status <> 'ACTIVE' THEN
            RAISE EXCEPTION
                'User must have active membership in this organization';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP INDEX rbac.uq_user_roles_one_active;
DROP INDEX rbac.uq_role_delegations_single_org;
DROP INDEX rbac.uq_user_roles_single_org;
DROP INDEX rbac.uq_roles_code_single_org;

ALTER TABLE rbac.user_data_scopes ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE rbac.role_delegations ALTER COLUMN organization_id SET NOT NULL;
