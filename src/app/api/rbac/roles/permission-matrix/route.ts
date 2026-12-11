import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { isUuid, pagination, pool } from "../../_lib";

/**
 * @swagger
 * /api/rbac/roles/permission-matrix:
 *   get:
 *     tags: [RBAC]
 *     summary: View role-permission matrix
 *     description: >
 *       One row per (role, permission) pair with `is_granted`, paginated by row. `pagination.total` counts roles.
 *     operationId: getRbacRolePermissionMatrix
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: moduleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: roleIds
 *         description: Comma-separated role UUIDs.
 *         schema: { type: string }
 *     responses:
 *       '200':
 *         description: Permission matrix retrieved successfully.
 *       '400':
 *         description: Invalid moduleId or roleIds.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission(["rbac.roles.read", "rbac.permissions.read"], { all: true });
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const moduleId = request.nextUrl.searchParams.get("moduleId");
        const roleIds = request.nextUrl.searchParams.get("roleIds")?.split(",").filter(Boolean);
        const conditions: string[] = [];
        const values: unknown[] = [];

        if (moduleId) {
            if (!isUuid(moduleId)) return jsonResponse({ status: false, message: "Invalid moduleId" }, 400);
            values.push(moduleId);
            conditions.push(`m.id=$${values.length}`);
        }
        if (roleIds?.length) {
            if (!roleIds.every(isUuid)) return jsonResponse({ status: false, message: "Invalid roleIds" }, 400);
            values.push(roleIds);
            conditions.push(`r.id=ANY($${values.length}::uuid[])`);
        }

        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        values.push(limit, offset);
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT r.id AS role_id,r.name AS role_name,r.code AS role_code,
                m.id AS module_id,m.name AS module_name,m.code AS module_code,
                p.id AS permission_id,p.name AS permission_name,p.code AS permission_code,
                (rp.id IS NOT NULL) AS is_granted
           FROM rbac.roles r
           CROSS JOIN rbac.permissions p
           JOIN rbac.modules m ON m.id=p.module_id
           LEFT JOIN rbac.role_permissions rp ON rp.role_id=r.id AND rp.permission_id=p.id
           ${where}
           ORDER BY r.name,m.sort_order,m.name,p.name
           LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(
                `SELECT COUNT(DISTINCT r.id)::int AS count
           FROM rbac.roles r
           CROSS JOIN rbac.permissions p
           JOIN rbac.modules m ON m.id=p.module_id
           LEFT JOIN rbac.role_permissions rp ON rp.role_id=r.id AND rp.permission_id=p.id
           ${where}`,
                values.slice(0, -2),
            ),
        ]);
        return jsonResponse({
            status: true,
            message: "Role-permission matrix retrieved successfully",
            data: rows.rows,
            pagination: { page, limit, total: count.rows[0].count },
        });
    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
