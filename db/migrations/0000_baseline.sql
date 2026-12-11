-- 0000_baseline.sql — snapshot of the live schema (TASKS P0-04 / P2-01).
-- Source: pg_dump 16.16 --schema-only --no-owner --no-privileges of secure_gate_control, 2026-12-11
--         (backups/live_schema_20261211.sql).
-- Cleaned for portability: removed psql-only \restrict/\unrestrict lines and
-- COMMENT ON EXTENSION (needs extension ownership). No OWNER/GRANT lines (dumped without them).
-- On the existing database this file is NOT executed: it is recorded with
--   node scripts/migrate.mjs --mark-applied 0000_baseline.sql
-- On an empty database it creates the schemas, pgcrypto, tables, constraints, indexes, functions and triggers.
-- Never edit this file after it is applied (CLAUDE.md §6). It has no down section.

--
-- PostgreSQL database dump
--


-- Dumped from database version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: audit; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA audit;


--
-- Name: auth; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA auth;


--
-- Name: core; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA core;


--
-- Name: rbac; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA rbac;


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: validate_role_delegation_scope(); Type: FUNCTION; Schema: rbac; Owner: -
--

CREATE FUNCTION rbac.validate_role_delegation_scope() RETURNS trigger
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


--
-- Name: validate_user_role_scope(); Type: FUNCTION; Schema: rbac; Owner: -
--

CREATE FUNCTION rbac.validate_user_role_scope() RETURNS trigger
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: audit; Owner: -
--

CREATE TABLE audit.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    actor_id uuid,
    action character varying(150) NOT NULL,
    entity_type character varying(100) NOT NULL,
    entity_id uuid,
    old_values jsonb,
    new_values jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: security_events; Type: TABLE; Schema: audit; Owner: -
--

CREATE TABLE audit.security_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    event_type character varying(100) NOT NULL,
    severity character varying(20) DEFAULT 'INFO'::character varying NOT NULL,
    ip_address inet,
    user_agent text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT security_events_severity_check CHECK (((severity)::text = ANY ((ARRAY['INFO'::character varying, 'WARNING'::character varying, 'HIGH'::character varying, 'CRITICAL'::character varying])::text[])))
);


--
-- Name: email_verification_tokens; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.email_verification_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: invitations; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    email character varying(255) NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    accepted_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mfa_methods; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.mfa_methods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    method_type character varying(30) NOT NULL,
    secret_encrypted text,
    is_enabled boolean DEFAULT false NOT NULL,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mfa_methods_method_type_check CHECK (((method_type)::text = ANY ((ARRAY['TOTP'::character varying, 'EMAIL'::character varying, 'SMS'::character varying, 'WEBAUTHN'::character varying])::text[])))
);


--
-- Name: password_reset_tokens; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.password_reset_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    ip_address inet,
    user_agent text,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    last_activity_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_settings; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.organization_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    setting_key character varying(150) NOT NULL,
    setting_value jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organizations; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(200) NOT NULL,
    code character varying(80) NOT NULL,
    description text,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT organizations_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'SUSPENDED'::character varying])::text[])))
);


--
-- Name: user_organizations; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.user_organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    membership_status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_organizations_membership_status_check CHECK (((membership_status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'SUSPENDED'::character varying])::text[])))
);


--
-- Name: user_profiles; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.user_profiles (
    user_id uuid NOT NULL,
    display_name character varying(150),
    bio text,
    avatar_url text,
    cover_image_url text,
    date_of_birth date,
    gender character varying(20),
    alternate_email character varying(255),
    alternate_mobile character varying(20),
    address_line_1 character varying(255),
    address_line_2 character varying(255),
    city character varying(100),
    state character varying(100),
    country character varying(100),
    postal_code character varying(20),
    website_url text,
    linkedin_url text,
    twitter_url text,
    timezone character varying(100) DEFAULT 'UTC'::character varying,
    locale character varying(20) DEFAULT 'en'::character varying,
    preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_public boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100),
    username character varying(100),
    email character varying(255) NOT NULL,
    mobile character varying(20),
    password_hash text,
    status character varying(20) DEFAULT 'INVITED'::character varying NOT NULL,
    email_verified_at timestamp with time zone,
    mobile_verified_at timestamp with time zone,
    failed_login_attempts integer DEFAULT 0 NOT NULL,
    locked_until timestamp with time zone,
    last_login_at timestamp with time zone,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_failed_login_attempts_check CHECK ((failed_login_attempts >= 0)),
    CONSTRAINT users_status_check CHECK (((status)::text = ANY ((ARRAY['INVITED'::character varying, 'ACTIVE'::character varying, 'SUSPENDED'::character varying, 'DISABLED'::character varying, 'LOCKED'::character varying])::text[])))
);


--
-- Name: modules; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.modules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(150) NOT NULL,
    code character varying(100) NOT NULL,
    description text,
    parent_id uuid,
    icon character varying(100),
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: permissions; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    module_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    code character varying(150) NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: role_delegations; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.role_delegations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    delegator_role_id uuid NOT NULL,
    target_role_id uuid NOT NULL,
    can_create_users boolean DEFAULT false NOT NULL,
    can_assign_role boolean DEFAULT false NOT NULL,
    can_manage_users boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT role_delegations_check CHECK ((delegator_role_id <> target_role_id))
);


--
-- Name: role_inheritance; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.role_inheritance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    parent_role_id uuid NOT NULL,
    child_role_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT role_inheritance_check CHECK ((parent_role_id <> child_role_id))
);


--
-- Name: role_permission_grants; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.role_permission_grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    delegator_role_id uuid NOT NULL,
    target_role_id uuid NOT NULL,
    permission_id uuid NOT NULL,
    granted_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT role_permission_grants_check CHECK ((delegator_role_id <> target_role_id))
);


--
-- Name: role_permissions; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.role_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL,
    granted_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: roles; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    name character varying(150) NOT NULL,
    code character varying(100) NOT NULL,
    description text,
    role_type character varying(20) DEFAULT 'CUSTOM'::character varying NOT NULL,
    is_system boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    CONSTRAINT roles_check CHECK ((((is_system = true) AND ((role_type)::text = 'SYSTEM'::text)) OR ((is_system = false) AND ((role_type)::text = 'CUSTOM'::text)))),
    CONSTRAINT roles_role_type_check CHECK (((role_type)::text = ANY ((ARRAY['SYSTEM'::character varying, 'CUSTOM'::character varying])::text[])))
);


--
-- Name: route_permissions; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.route_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    module_id uuid NOT NULL,
    permission_id uuid NOT NULL,
    route_path character varying(500) NOT NULL,
    http_method character varying(10) DEFAULT 'PAGE'::character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT route_permissions_http_method_check CHECK (((http_method)::text = ANY ((ARRAY['PAGE'::character varying, 'GET'::character varying, 'POST'::character varying, 'PUT'::character varying, 'PATCH'::character varying, 'DELETE'::character varying])::text[])))
);


--
-- Name: user_data_scopes; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.user_data_scopes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    scope_type character varying(50) NOT NULL,
    scope_id uuid NOT NULL,
    assigned_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: rbac; Owner: -
--

CREATE TABLE rbac.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role_id uuid NOT NULL,
    organization_id uuid,
    assigned_by uuid,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT user_roles_check CHECK (((expires_at IS NULL) OR (expires_at > assigned_at)))
);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: audit; Owner: -
--

ALTER TABLE ONLY audit.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: security_events security_events_pkey; Type: CONSTRAINT; Schema: audit; Owner: -
--

ALTER TABLE ONLY audit.security_events
    ADD CONSTRAINT security_events_pkey PRIMARY KEY (id);


--
-- Name: email_verification_tokens email_verification_tokens_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.email_verification_tokens
    ADD CONSTRAINT email_verification_tokens_pkey PRIMARY KEY (id);


--
-- Name: email_verification_tokens email_verification_tokens_token_hash_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.email_verification_tokens
    ADD CONSTRAINT email_verification_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: invitations invitations_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (id);


--
-- Name: invitations invitations_token_hash_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.invitations
    ADD CONSTRAINT invitations_token_hash_key UNIQUE (token_hash);


--
-- Name: mfa_methods mfa_methods_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.mfa_methods
    ADD CONSTRAINT mfa_methods_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_token_hash_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_token_hash_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.sessions
    ADD CONSTRAINT sessions_token_hash_key UNIQUE (token_hash);


--
-- Name: organization_settings organization_settings_organization_id_setting_key_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organization_settings
    ADD CONSTRAINT organization_settings_organization_id_setting_key_key UNIQUE (organization_id, setting_key);


--
-- Name: organization_settings organization_settings_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organization_settings
    ADD CONSTRAINT organization_settings_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_code_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizations
    ADD CONSTRAINT organizations_code_key UNIQUE (code);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: user_organizations user_organizations_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_organizations
    ADD CONSTRAINT user_organizations_pkey PRIMARY KEY (id);


--
-- Name: user_organizations user_organizations_user_id_organization_id_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_organizations
    ADD CONSTRAINT user_organizations_user_id_organization_id_key UNIQUE (user_id, organization_id);


--
-- Name: user_organizations user_organizations_user_id_organization_id_membership_statu_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_organizations
    ADD CONSTRAINT user_organizations_user_id_organization_id_membership_statu_key UNIQUE (user_id, organization_id, membership_status);


--
-- Name: user_profiles user_profiles_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_profiles
    ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: modules modules_code_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.modules
    ADD CONSTRAINT modules_code_key UNIQUE (code);


--
-- Name: modules modules_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.modules
    ADD CONSTRAINT modules_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_code_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.permissions
    ADD CONSTRAINT permissions_code_key UNIQUE (code);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: role_delegations role_delegations_organization_id_delegator_role_id_target_r_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_organization_id_delegator_role_id_target_r_key UNIQUE (organization_id, delegator_role_id, target_role_id);


--
-- Name: role_delegations role_delegations_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_pkey PRIMARY KEY (id);


--
-- Name: role_inheritance role_inheritance_parent_role_id_child_role_id_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_inheritance
    ADD CONSTRAINT role_inheritance_parent_role_id_child_role_id_key UNIQUE (parent_role_id, child_role_id);


--
-- Name: role_inheritance role_inheritance_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_inheritance
    ADD CONSTRAINT role_inheritance_pkey PRIMARY KEY (id);


--
-- Name: role_permission_grants role_permission_grants_delegator_role_id_target_role_id_per_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_delegator_role_id_target_role_id_per_key UNIQUE (delegator_role_id, target_role_id, permission_id);


--
-- Name: role_permission_grants role_permission_grants_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_role_id_permission_id_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permissions
    ADD CONSTRAINT role_permissions_role_id_permission_id_key UNIQUE (role_id, permission_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: route_permissions route_permissions_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.route_permissions
    ADD CONSTRAINT route_permissions_pkey PRIMARY KEY (id);


--
-- Name: route_permissions route_permissions_route_path_http_method_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.route_permissions
    ADD CONSTRAINT route_permissions_route_path_http_method_key UNIQUE (route_path, http_method);


--
-- Name: user_data_scopes user_data_scopes_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_pkey PRIMARY KEY (id);


--
-- Name: user_data_scopes user_data_scopes_user_id_organization_id_scope_type_scope_i_key; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_user_id_organization_id_scope_type_scope_i_key UNIQUE (user_id, organization_id, scope_type, scope_id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: idx_audit_action; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_audit_action ON audit.audit_logs USING btree (action);


--
-- Name: idx_audit_actor; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_audit_actor ON audit.audit_logs USING btree (actor_id);


--
-- Name: idx_audit_created; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_audit_created ON audit.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_entity; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_audit_entity ON audit.audit_logs USING btree (entity_type, entity_id);


--
-- Name: idx_audit_organization; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_audit_organization ON audit.audit_logs USING btree (organization_id);


--
-- Name: idx_security_events_created; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_security_events_created ON audit.security_events USING btree (created_at DESC);


--
-- Name: idx_security_events_type; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_security_events_type ON audit.security_events USING btree (event_type);


--
-- Name: idx_security_events_user; Type: INDEX; Schema: audit; Owner: -
--

CREATE INDEX idx_security_events_user ON audit.security_events USING btree (user_id);


--
-- Name: idx_email_verification_user; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_email_verification_user ON auth.email_verification_tokens USING btree (user_id);


--
-- Name: idx_invitations_expiry; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_invitations_expiry ON auth.invitations USING btree (expires_at);


--
-- Name: idx_invitations_user; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_invitations_user ON auth.invitations USING btree (user_id);


--
-- Name: idx_mfa_methods_user; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_mfa_methods_user ON auth.mfa_methods USING btree (user_id);


--
-- Name: idx_password_reset_user; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_password_reset_user ON auth.password_reset_tokens USING btree (user_id);


--
-- Name: idx_sessions_expiry; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_sessions_expiry ON auth.sessions USING btree (expires_at);


--
-- Name: idx_sessions_user; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX idx_sessions_user ON auth.sessions USING btree (user_id);


--
-- Name: idx_user_organizations_org; Type: INDEX; Schema: core; Owner: -
--

CREATE INDEX idx_user_organizations_org ON core.user_organizations USING btree (organization_id);


--
-- Name: idx_users_created_by; Type: INDEX; Schema: core; Owner: -
--

CREATE INDEX idx_users_created_by ON core.users USING btree (created_by);


--
-- Name: idx_users_status; Type: INDEX; Schema: core; Owner: -
--

CREATE INDEX idx_users_status ON core.users USING btree (status);


--
-- Name: uq_users_email_lower; Type: INDEX; Schema: core; Owner: -
--

CREATE UNIQUE INDEX uq_users_email_lower ON core.users USING btree (lower((email)::text));


--
-- Name: uq_users_username_lower; Type: INDEX; Schema: core; Owner: -
--

CREATE UNIQUE INDEX uq_users_username_lower ON core.users USING btree (lower((username)::text)) WHERE (username IS NOT NULL);


--
-- Name: idx_modules_parent; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_modules_parent ON rbac.modules USING btree (parent_id);


--
-- Name: idx_permission_grants_delegator; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_permission_grants_delegator ON rbac.role_permission_grants USING btree (delegator_role_id);


--
-- Name: idx_permissions_active; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_permissions_active ON rbac.permissions USING btree (is_active);


--
-- Name: idx_permissions_module; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_permissions_module ON rbac.permissions USING btree (module_id);


--
-- Name: idx_role_delegations_delegator; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_role_delegations_delegator ON rbac.role_delegations USING btree (delegator_role_id);


--
-- Name: idx_role_delegations_target; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_role_delegations_target ON rbac.role_delegations USING btree (target_role_id);


--
-- Name: idx_role_inheritance_child; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_role_inheritance_child ON rbac.role_inheritance USING btree (child_role_id);


--
-- Name: idx_role_permissions_permission; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_role_permissions_permission ON rbac.role_permissions USING btree (permission_id);


--
-- Name: idx_role_permissions_role; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_role_permissions_role ON rbac.role_permissions USING btree (role_id);


--
-- Name: idx_roles_active; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_roles_active ON rbac.roles USING btree (is_active);


--
-- Name: idx_roles_organization; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_roles_organization ON rbac.roles USING btree (organization_id);


--
-- Name: idx_route_permissions_module; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_route_permissions_module ON rbac.route_permissions USING btree (module_id);


--
-- Name: idx_route_permissions_permission; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_route_permissions_permission ON rbac.route_permissions USING btree (permission_id);


--
-- Name: idx_user_data_scopes_resource; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_user_data_scopes_resource ON rbac.user_data_scopes USING btree (scope_type, scope_id);


--
-- Name: idx_user_data_scopes_user; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_user_data_scopes_user ON rbac.user_data_scopes USING btree (user_id, organization_id);


--
-- Name: idx_user_roles_org; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_user_roles_org ON rbac.user_roles USING btree (organization_id);


--
-- Name: idx_user_roles_role; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_user_roles_role ON rbac.user_roles USING btree (role_id);


--
-- Name: idx_user_roles_user; Type: INDEX; Schema: rbac; Owner: -
--

CREATE INDEX idx_user_roles_user ON rbac.user_roles USING btree (user_id);


--
-- Name: uq_roles_global_code; Type: INDEX; Schema: rbac; Owner: -
--

CREATE UNIQUE INDEX uq_roles_global_code ON rbac.roles USING btree (code) WHERE (organization_id IS NULL);


--
-- Name: uq_roles_org_code; Type: INDEX; Schema: rbac; Owner: -
--

CREATE UNIQUE INDEX uq_roles_org_code ON rbac.roles USING btree (organization_id, code) WHERE (organization_id IS NOT NULL);


--
-- Name: uq_user_roles_global; Type: INDEX; Schema: rbac; Owner: -
--

CREATE UNIQUE INDEX uq_user_roles_global ON rbac.user_roles USING btree (user_id, role_id) WHERE (organization_id IS NULL);


--
-- Name: uq_user_roles_org; Type: INDEX; Schema: rbac; Owner: -
--

CREATE UNIQUE INDEX uq_user_roles_org ON rbac.user_roles USING btree (user_id, role_id, organization_id) WHERE (organization_id IS NOT NULL);


--
-- Name: role_delegations trg_validate_role_delegation_scope; Type: TRIGGER; Schema: rbac; Owner: -
--

CREATE TRIGGER trg_validate_role_delegation_scope BEFORE INSERT OR UPDATE ON rbac.role_delegations FOR EACH ROW EXECUTE FUNCTION rbac.validate_role_delegation_scope();


--
-- Name: user_roles trg_validate_user_role_scope; Type: TRIGGER; Schema: rbac; Owner: -
--

CREATE TRIGGER trg_validate_user_role_scope BEFORE INSERT OR UPDATE OF user_id, role_id, organization_id ON rbac.user_roles FOR EACH ROW EXECUTE FUNCTION rbac.validate_user_role_scope();


--
-- Name: audit_logs audit_logs_actor_id_fkey; Type: FK CONSTRAINT; Schema: audit; Owner: -
--

ALTER TABLE ONLY audit.audit_logs
    ADD CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: audit_logs audit_logs_organization_id_fkey; Type: FK CONSTRAINT; Schema: audit; Owner: -
--

ALTER TABLE ONLY audit.audit_logs
    ADD CONSTRAINT audit_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE SET NULL;


--
-- Name: security_events security_events_user_id_fkey; Type: FK CONSTRAINT; Schema: audit; Owner: -
--

ALTER TABLE ONLY audit.security_events
    ADD CONSTRAINT security_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: email_verification_tokens email_verification_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.email_verification_tokens
    ADD CONSTRAINT email_verification_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_created_by_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: invitations invitations_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.invitations
    ADD CONSTRAINT invitations_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: mfa_methods mfa_methods_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.mfa_methods
    ADD CONSTRAINT mfa_methods_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: password_reset_tokens password_reset_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: organization_settings organization_settings_organization_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organization_settings
    ADD CONSTRAINT organization_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE CASCADE;


--
-- Name: user_organizations user_organizations_organization_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_organizations
    ADD CONSTRAINT user_organizations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE CASCADE;


--
-- Name: user_organizations user_organizations_user_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_organizations
    ADD CONSTRAINT user_organizations_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: user_profiles user_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.user_profiles
    ADD CONSTRAINT user_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- Name: users users_created_by_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.users
    ADD CONSTRAINT users_created_by_fkey FOREIGN KEY (created_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: users users_updated_by_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.users
    ADD CONSTRAINT users_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: modules modules_parent_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.modules
    ADD CONSTRAINT modules_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES rbac.modules(id) ON DELETE RESTRICT;


--
-- Name: permissions permissions_module_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.permissions
    ADD CONSTRAINT permissions_module_id_fkey FOREIGN KEY (module_id) REFERENCES rbac.modules(id) ON DELETE RESTRICT;


--
-- Name: role_delegations role_delegations_created_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_created_by_fkey FOREIGN KEY (created_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: role_delegations role_delegations_delegator_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_delegator_role_id_fkey FOREIGN KEY (delegator_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_delegations role_delegations_organization_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE CASCADE;


--
-- Name: role_delegations role_delegations_target_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_delegations
    ADD CONSTRAINT role_delegations_target_role_id_fkey FOREIGN KEY (target_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_inheritance role_inheritance_child_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_inheritance
    ADD CONSTRAINT role_inheritance_child_role_id_fkey FOREIGN KEY (child_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_inheritance role_inheritance_parent_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_inheritance
    ADD CONSTRAINT role_inheritance_parent_role_id_fkey FOREIGN KEY (parent_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_permission_grants role_permission_grants_delegator_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_delegator_role_id_fkey FOREIGN KEY (delegator_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_permission_grants role_permission_grants_granted_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: role_permission_grants role_permission_grants_permission_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES rbac.permissions(id) ON DELETE RESTRICT;


--
-- Name: role_permission_grants role_permission_grants_target_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permission_grants
    ADD CONSTRAINT role_permission_grants_target_role_id_fkey FOREIGN KEY (target_role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_granted_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permissions
    ADD CONSTRAINT role_permissions_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: role_permissions role_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES rbac.permissions(id) ON DELETE RESTRICT;


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES rbac.roles(id) ON DELETE CASCADE;


--
-- Name: roles roles_created_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.roles
    ADD CONSTRAINT roles_created_by_fkey FOREIGN KEY (created_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: roles roles_organization_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.roles
    ADD CONSTRAINT roles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE CASCADE;


--
-- Name: roles roles_updated_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.roles
    ADD CONSTRAINT roles_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: route_permissions route_permissions_module_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.route_permissions
    ADD CONSTRAINT route_permissions_module_id_fkey FOREIGN KEY (module_id) REFERENCES rbac.modules(id) ON DELETE CASCADE;


--
-- Name: route_permissions route_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.route_permissions
    ADD CONSTRAINT route_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES rbac.permissions(id) ON DELETE RESTRICT;


--
-- Name: user_data_scopes user_data_scopes_assigned_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: user_data_scopes user_data_scopes_user_id_organization_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_data_scopes
    ADD CONSTRAINT user_data_scopes_user_id_organization_id_fkey FOREIGN KEY (user_id, organization_id) REFERENCES core.user_organizations(user_id, organization_id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_assigned_by_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_roles
    ADD CONSTRAINT user_roles_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES core.users(id) ON DELETE SET NULL;


--
-- Name: user_roles user_roles_organization_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_roles
    ADD CONSTRAINT user_roles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES core.organizations(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES rbac.roles(id) ON DELETE RESTRICT;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: rbac; Owner: -
--

ALTER TABLE ONLY rbac.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


