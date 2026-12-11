-- 0004_revoke_sessions_single_org.sql — TASKS P4-08, decision D8 (accepted).
-- Cut-over to single-organization identity: every existing session is revoked, so every user logs in again.
-- Tokens issued before P4 carry an organizationId claim and the role NAME; after this migration no such
-- token is accepted, because getCurrentUser() requires auth.sessions.revoked_at IS NULL.
-- Covers every row not yet revoked, including expired ones (already unusable) so that no token can survive.
-- Apply together with the deploy of the P4 code; announce the forced re-login to users beforehand.

UPDATE auth.sessions
SET revoked_at = NOW()
WHERE revoked_at IS NULL;

-- No down section, on purpose (so `migrate.mjs --down` refuses this file instead of silently dropping its
-- history row). Revoking sessions cannot be undone meaningfully: the old tokens are gone from the
-- browsers that logged out, and re-activating sessions would re-admit tokens issued before the cut-over.
-- Which rows were active is not recorded (revoked_at alone cannot tell them apart from later logouts).
-- To roll back the deploy, redeploy the previous code; users simply log in again.
