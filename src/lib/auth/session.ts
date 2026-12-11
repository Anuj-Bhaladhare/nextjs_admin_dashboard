
import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { ACCESS_TOKEN_COOKIE } from "./cookie";
import { getPostgresPool } from "@/lib/db/client";
import { verifyAccessToken } from "./jwt";

export function hashAccessToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export async function getCurrentUser() {
    const cookieStore = await cookies();

    const token = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

    if (!token) {
        return null;
    }

    const payload = await verifyAccessToken(token);

    if (!payload) {
        return null;
    }

    // Single organization: the session is valid when the session row, the user, the role assignment
    // and the role are all active. role = role CODE (authorization), roleName = display text.
    const result = await getPostgresPool().query<{ role_code: string; role_name: string }>(
        `SELECT roles.code AS role_code,
                roles.name AS role_name
         FROM auth.sessions AS auth_session
         JOIN core.users AS users ON users.id = auth_session.user_id
         JOIN rbac.user_roles AS user_roles
           ON user_roles.user_id = users.id
          AND user_roles.role_id = $4
          AND user_roles.is_active = TRUE
          AND (user_roles.expires_at IS NULL OR user_roles.expires_at > NOW())
         JOIN rbac.roles AS roles
           ON roles.id = user_roles.role_id
          AND roles.is_active = TRUE
         WHERE auth_session.id = $1
           AND auth_session.user_id = $2
           AND auth_session.token_hash = $3
           AND auth_session.revoked_at IS NULL
           AND auth_session.expires_at > NOW()
           AND users.status = 'ACTIVE'`,
        [
            payload.sessionId,
            payload.userId,
            hashAccessToken(token),
            payload.roleId,
        ],
    );

    // uq_user_roles_one_active (D10) guarantees at most one row.
    if (result.rowCount !== 1 || !result.rows[0]?.role_code) {
        return null;
    }

    return {
        id: payload.userId,
        role: result.rows[0].role_code,
        roleName: result.rows[0].role_name,
        sessionId: payload.sessionId,
        roleId: payload.roleId,
    };
}
