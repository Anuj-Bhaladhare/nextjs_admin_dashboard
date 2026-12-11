import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { SUPER_ADMIN_ROLE_CODE } from "@/lib/auth/authorize";
import { getPostgresPool } from "@/lib/db/client";

export const pool = getPostgresPool();

export const ADMIN_ROLE_CODE = "ADMIN";

// The logged-in user as the RBAC helpers see it. Routes pass `auth.user` from requirePermission()
// (lib/auth/authorize.ts), which decides who may call a route at all (TASKS P5-08).
export type RbacActor = {
    id: string;
    role: string;
    sessionId: string;
    roleId: string;
};

// actor.role is the role CODE (session.ts, P4-02); names are display text only.
export function isSuperAdmin(actor: RbacActor): boolean {
    return actor.role === SUPER_ADMIN_ROLE_CODE;
}

export function isAdmin(actor: RbacActor): boolean {
    return actor.role === ADMIN_ROLE_CODE;
}

export function isUuid(value: unknown): value is string {
    return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function badRequest(message: string) {
    return jsonResponse({ status: false, message }, 400);
}

export function notFound(message: string) {
    return jsonResponse({ status: false, message }, 404);
}

export function forbidden() {
    return jsonResponse({ status: false, message: "Forbidden" }, 403);
}

export async function readJson(request: NextRequest): Promise<Record<string, unknown> | null> {
    try {
        const body = await request.json();
        return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

export function pagination(request: NextRequest, maxLimit = 100) {
    const url = request.nextUrl;
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "20", 10) || 20));
    return { page, limit, offset: (page - 1) * limit };
}

export function booleanParam(request: NextRequest, name: string): boolean | undefined {
    const value = request.nextUrl.searchParams.get(name);
    if (value === null) return undefined;
    if (value === "true") return true;
    if (value === "false") return false;
    return undefined;
}

export async function audit(
    actor: RbacActor,
    action: string,
    entityType: string,
    entityId: string | null,
    oldValues: unknown,
    newValues: unknown,
) {
    await pool.query(
        `INSERT INTO audit.audit_logs
      (actor_id, action, entity_type, entity_id, old_values, new_values)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
        [actor.id, action, entityType, entityId, JSON.stringify(oldValues ?? null), JSON.stringify(newValues ?? null)],
    );
}

// Columns every role response uses. Explicit on purpose: legacy tenant columns stay out of responses, and
// responses stay the same when the contract migration (0005) drops them.
export const ROLE_COLUMNS = `id, name, code, description, role_type, is_system, is_active,
            created_by, updated_by, created_at, updated_at`;

// Delegation columns for responses (explicit for the same reason as ROLE_COLUMNS; see DATABASE.md §5).
const DELEGATION_COLUMN_NAMES = [
    "id",
    "delegator_role_id",
    "target_role_id",
    "can_create_users",
    "can_assign_role",
    "can_manage_users",
    "is_active",
    "created_by",
    "created_at",
];

export function delegationColumns(alias?: string): string {
    return DELEGATION_COLUMN_NAMES.map((column) => (alias ? `${alias}.${column}` : column)).join(", ");
}

// Role visibility (ARCHITECTURE.md §9, D16): every actor that passed the route's requirePermission()
// reads every role, system roles included. Write protection is separate: see canModifyRole().
export async function roleVisibleTo(_actor: RbacActor, roleId: string) {
    const result = await pool.query(
        `SELECT ${ROLE_COLUMNS}
       FROM rbac.roles WHERE id = $1`,
        [roleId],
    );
    return result.rows[0] ?? null;
}

// System roles (SUPER_ADMIN, ADMIN) are read-only to everyone except SUPER_ADMIN (ARCHITECTURE.md §9, D16).
// The ADMIN limits apply to every non-SUPER_ADMIN actor, so a custom role that is given an rbac.* permission
// is never less restricted than ADMIN.
export function canModifyRole(actor: RbacActor, role: { is_system: boolean }): boolean {
    if (isSuperAdmin(actor)) {
        return true;
    }
    return role.is_system === false;
}

export async function permissionVisibleTo(actor: RbacActor, permissionId: string) {
    const result = await pool.query(
        `SELECT p.*, m.code AS module_code, m.name AS module_name, m.is_active AS module_is_active
       FROM rbac.permissions p
       JOIN rbac.modules m ON m.id = p.module_id
      WHERE p.id = $1`,
        [permissionId],
    );
    return result.rows[0] ?? null;
}

export async function validatePermissionAssignment(actor: RbacActor, roleId: string, permissionIds: string[]) {
    const role = await roleVisibleTo(actor, roleId);
    if (!role)
        return {
            valid: false,
            reason: "ROLE_NOT_FOUND_OR_OUT_OF_SCOPE",
            invalidPermissions: [],
            inactivePermissions: [],
            unauthorizedPermissions: [],
        };
    if (!canModifyRole(actor, role)) {
        return {
            valid: false,
            reason: "SYSTEM_ROLE_PROTECTED",
            invalidPermissions: [],
            inactivePermissions: [],
            unauthorizedPermissions: [],
        };
    }
    if (!permissionIds.length)
        return {
            valid: true,
            reason: null,
            invalidPermissions: [],
            inactivePermissions: [],
            unauthorizedPermissions: [],
        };

    const uniqueIds = [...new Set(permissionIds)];
    if (!uniqueIds.every(isUuid)) {
        return {
            valid: false,
            reason: "INVALID_PERMISSION_ID",
            invalidPermissions: uniqueIds.filter((id) => !isUuid(id)),
            inactivePermissions: [],
            unauthorizedPermissions: [],
        };
    }

    const result = await pool.query(`SELECT id, is_active FROM rbac.permissions WHERE id = ANY($1::uuid[])`, [
        uniqueIds,
    ]);
    const found = new Map(result.rows.map((row) => [row.id, row]));
    const invalidPermissions = uniqueIds.filter((id) => !found.has(id));
    const inactivePermissions = uniqueIds.filter((id) => found.get(id)?.is_active === false);
    let unauthorizedPermissions: string[] = [];

    if (!isSuperAdmin(actor)) {
        // Everyone but SUPER_ADMIN (ADMIN included) may assign only permissions granted to its own role
        // (ARCHITECTURE.md §9).
        const grants = await pool.query(
            `SELECT permission_id
         FROM rbac.role_permission_grants
        WHERE delegator_role_id = $1
          AND permission_id = ANY($2::uuid[])`,
            [actor.roleId, uniqueIds],
        );
        const allowed = new Set(grants.rows.map((row) => row.permission_id));
        unauthorizedPermissions = uniqueIds.filter((id) => found.has(id) && !allowed.has(id));
    }

    const valid =
        invalidPermissions.length === 0 && inactivePermissions.length === 0 && unauthorizedPermissions.length === 0;
    return {
        valid,
        reason: valid ? null : "ASSIGNMENT_POLICY_VIOLATION",
        invalidPermissions,
        inactivePermissions,
        unauthorizedPermissions,
    };
}
