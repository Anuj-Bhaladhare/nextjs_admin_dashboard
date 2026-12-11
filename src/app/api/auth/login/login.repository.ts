import { getPostgresPool } from "@/lib/db/client";
import type { LoginRole, LoginUser } from "./login.types";

const pool = getPostgresPool();

// Data access for POST /api/auth/login.
// Every function returns the row, null when nothing matches, or throws on a database error.
// It never builds an HTTP response (CLAUDE.md §5).
const LoginRepository = () => {

    // Email is matched case-insensitively (unique index uq_users_email_lower).
    const getUserByEmail = async (email: string): Promise<LoginUser | null> => {
        const result = await pool.query<LoginUser>(
            `SELECT id,
                    first_name,
                    last_name,
                    email,
                    password_hash,
                    status,
                    failed_login_attempts,
                    locked_until,
                    (locked_until IS NOT NULL AND locked_until > NOW()) AS is_locked
             FROM core.users
             WHERE lower(email) = $1
             LIMIT 1`,
            [email],
        );

        return result.rows[0] ?? null;
    };

    // Deterministic role choice: the oldest active, non-expired assignment of an active role.
    const getActiveRoleByUserId = async (userId: string): Promise<LoginRole | null> => {
        const result = await pool.query<LoginRole>(
            `SELECT roles.id,
                    roles.code,
                    roles.name
             FROM rbac.user_roles AS user_roles
             JOIN rbac.roles AS roles
               ON roles.id = user_roles.role_id
              AND roles.is_active = TRUE
             WHERE user_roles.user_id = $1
               AND user_roles.is_active = TRUE
               AND (user_roles.expires_at IS NULL OR user_roles.expires_at > NOW())
             ORDER BY user_roles.assigned_at ASC, user_roles.id ASC
             LIMIT 1`,
            [userId],
        );

        return result.rows[0] ?? null;
    };

    // Wrong password: count the failure; lock the account when the limit is reached.
    // A lock that has already expired starts a fresh count.
    const recordFailedLogin = async (
        userId: string,
        maxAttempts: number,
        lockMinutes: number,
    ): Promise<void> => {
        await pool.query(
            `UPDATE core.users
             SET failed_login_attempts =
                     CASE
                         WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
                         ELSE failed_login_attempts + 1
                     END,
                 locked_until =
                     CASE
                         WHEN (CASE
                                   WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
                                   ELSE failed_login_attempts + 1
                               END) >= $2
                         THEN NOW() + make_interval(mins => $3)
                         ELSE NULL
                     END,
                 updated_at = NOW()
             WHERE id = $1`,
            [userId, maxAttempts, lockMinutes],
        );
    };

    // Successful login: clear the failure counter and lock, remember the login time.
    const recordSuccessfulLogin = async (userId: string): Promise<void> => {
        await pool.query(
            `UPDATE core.users
             SET failed_login_attempts = 0,
                 locked_until = NULL,
                 last_login_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [userId],
        );
    };

    return [{
        getUserByEmail,
        getActiveRoleByUserId,
        recordFailedLogin,
        recordSuccessfulLogin,
    }] as const;

};

export default LoginRepository;
