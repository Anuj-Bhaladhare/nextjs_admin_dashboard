import "server-only";

import { cache } from "react";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "./session";

// Authorization by permission CODE (TASKS P4-07, ARCHITECTURE.md §5 and §8).
// The user has one active role (D10). Effective permissions = the role's own permissions plus those of
// every ancestor role reachable through rbac.role_inheritance (child inherits from parent).

export const SUPER_ADMIN_ROLE_CODE = "SUPER_ADMIN";

export type AuthUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export type AuthResult<T> = { user: T } | { response: ReturnType<typeof jsonResponse> };

export interface PermissionOptions {
    // true: every listed code is required. false (default): any one of them is enough.
    all?: boolean;
}

// Recursive walk child → parent. UNION (not UNION ALL) drops rows already seen, so a cycle in
// role_inheritance ends the recursion instead of looping. Ancestor roles must be active to contribute;
// permissions and their modules must be active.
export const EFFECTIVE_PERMISSIONS_SQL = `
    WITH RECURSIVE role_tree (role_id) AS (
        SELECT $1::uuid
        UNION
        SELECT inheritance.parent_role_id
        FROM rbac.role_inheritance AS inheritance
        JOIN role_tree ON inheritance.child_role_id = role_tree.role_id
        JOIN rbac.roles AS parent_role
          ON parent_role.id = inheritance.parent_role_id
         AND parent_role.is_active = TRUE
    )
    SELECT DISTINCT permissions.code
    FROM role_tree
    JOIN rbac.role_permissions AS role_permissions ON role_permissions.role_id = role_tree.role_id
    JOIN rbac.permissions AS permissions
      ON permissions.id = role_permissions.permission_id
     AND permissions.is_active = TRUE
    JOIN rbac.modules AS modules
      ON modules.id = permissions.module_id
     AND modules.is_active = TRUE
    ORDER BY permissions.code`;

// Runs once per request for a given role (React cache is request-scoped on the server).
export const getEffectivePermissions = cache(async (roleId: string): Promise<ReadonlySet<string>> => {
    const result = await getPostgresPool().query<{ code: string }>(EFFECTIVE_PERMISSIONS_SQL, [roleId]);
    return new Set(result.rows.map((row) => row.code));
});

export function isSuperAdminUser(user: Pick<AuthUser, "role">): boolean {
    return user.role === SUPER_ADMIN_ROLE_CODE;
}

const unauthorized = () => ({ response: jsonResponse({ status: false, message: "Unauthorized" }, 401) });
const forbidden = () => ({ response: jsonResponse({ status: false, message: "Forbidden" }, 403) });

// 401 when there is no valid session (getCurrentUser checks token, session row, user, role).
export async function requireUser(): Promise<AuthResult<AuthUser>> {
    const user = await getCurrentUser();
    return user ? { user } : unauthorized();
}

// SUPER_ADMIN is always allowed. An empty code list is never allowed.
export async function hasPermission(
    user: Pick<AuthUser, "role" | "roleId">,
    codes: string | readonly string[],
    options: PermissionOptions = {},
): Promise<boolean> {
    if (isSuperAdminUser(user)) {
        return true;
    }

    const required = typeof codes === "string" ? [codes] : [...codes];
    if (required.length === 0) {
        return false;
    }

    const granted = await getEffectivePermissions(user.roleId);
    return options.all
        ? required.every((code) => granted.has(code))
        : required.some((code) => granted.has(code));
}

// Route handler guard: `const auth = await requirePermission("users.read"); if ("response" in auth) return auth.response;`
export async function requirePermission(
    codes: string | readonly string[],
    options: PermissionOptions = {},
): Promise<AuthResult<AuthUser>> {
    const auth = await requireUser();
    if ("response" in auth) {
        return auth;
    }

    return (await hasPermission(auth.user, codes, options)) ? auth : forbidden();
}
