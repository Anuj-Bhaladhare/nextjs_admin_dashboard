import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getCurrentUser } from "@/lib/auth/session";
import { getPostgresPool } from "@/lib/db/client";

export const pool = getPostgresPool();

export type RbacActor = {
  id: string;
  role: string;
  organization_id: string | null;
  sessionId: string;
  roleId: string;
};

export function isSuperAdmin(actor: RbacActor): boolean {
  return actor.role === "SUPER_ADMIN" || actor.role === "SUPER ADMIN";
}

export function isAdmin(actor: RbacActor): boolean {
  return actor.role === "ADMIN";
}

export async function requireActor(): Promise<
  | { actor: RbacActor }
  | { response: ReturnType<typeof jsonResponse> }
> {
  const actor = await getCurrentUser();
  if (!actor) {
    return { response: jsonResponse({ status: false, message: "Unauthorized" }, 401) };
  }
  if (!isSuperAdmin(actor) && !isAdmin(actor)) {
    return { response: jsonResponse({ status: false, message: "Forbidden" }, 403) };
  }
  return { actor };
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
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
    return body && typeof body === "object" && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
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
      (organization_id, actor_id, action, entity_type, entity_id, old_values, new_values)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
    [
      actor.organization_id,
      actor.id,
      action,
      entityType,
      entityId,
      JSON.stringify(oldValues ?? null),
      JSON.stringify(newValues ?? null),
    ],
  );
}

export async function roleVisibleTo(actor: RbacActor, roleId: string) {
  const result = await pool.query(
    `SELECT id, organization_id, name, code, description, role_type, is_system, is_active,
            created_by, updated_by, created_at, updated_at
       FROM rbac.roles WHERE id = $1`,
    [roleId],
  );
  const role = result.rows[0];
  if (!role) return null;
  if (isSuperAdmin(actor)) return role;
  if (role.organization_id && actor.organization_id && role.organization_id === actor.organization_id) {
    return role;
  }
  return null;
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

export async function validatePermissionAssignment(
  actor: RbacActor,
  roleId: string,
  permissionIds: string[],
) {
  const role = await roleVisibleTo(actor, roleId);
  if (!role) return { valid: false, reason: "ROLE_NOT_FOUND_OR_OUT_OF_SCOPE", invalidPermissions: [], inactivePermissions: [], unauthorizedPermissions: [] };
  if (role.is_system && !isSuperAdmin(actor)) {
    return { valid: false, reason: "SYSTEM_ROLE_PROTECTED", invalidPermissions: [], inactivePermissions: [], unauthorizedPermissions: [] };
  }
  if (!permissionIds.length) return { valid: true, reason: null, invalidPermissions: [], inactivePermissions: [], unauthorizedPermissions: [] };

  const uniqueIds = [...new Set(permissionIds)];
  if (!uniqueIds.every(isUuid)) {
    return { valid: false, reason: "INVALID_PERMISSION_ID", invalidPermissions: uniqueIds.filter((id) => !isUuid(id)), inactivePermissions: [], unauthorizedPermissions: [] };
  }

  const result = await pool.query(
    `SELECT id, is_active FROM rbac.permissions WHERE id = ANY($1::uuid[])`,
    [uniqueIds],
  );
  const found = new Map(result.rows.map((row) => [row.id, row]));
  const invalidPermissions = uniqueIds.filter((id) => !found.has(id));
  const inactivePermissions = uniqueIds.filter((id) => found.get(id)?.is_active === false);
  let unauthorizedPermissions: string[] = [];

  if (isAdmin(actor)) {
    const grants = await pool.query(
      `SELECT permission_id
         FROM rbac.role_permission_grants g
         JOIN rbac.roles dr ON dr.id = g.delegator_role_id
         JOIN rbac.roles tr ON tr.id = g.target_role_id
        WHERE dr.organization_id = $1
          AND tr.organization_id = $1
          AND g.delegator_role_id = $3
          AND g.permission_id = ANY($2::uuid[])`,
      [actor.organization_id, uniqueIds, actor.roleId],
    );
    const allowed = new Set(grants.rows.map((row) => row.permission_id));
    unauthorizedPermissions = uniqueIds.filter((id) =>
      found.has(id) && !allowed.has(id),
    );
  }

  const valid = invalidPermissions.length === 0
    && inactivePermissions.length === 0
    && unauthorizedPermissions.length === 0;
  return { valid, reason: valid ? null : "ASSIGNMENT_POLICY_VIOLATION", invalidPermissions, inactivePermissions, unauthorizedPermissions };
}
