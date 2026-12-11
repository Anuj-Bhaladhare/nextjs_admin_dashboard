import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, ROLE_COLUMNS } from "../../../_lib";

// Analyze permission impact
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}/impact:
 *   get:
 *     tags: [RBAC]
 *     summary: Analyze permission impact
 *     description: >
 *       What changing the permission would affect: the roles that hold it directly and the number of active,
 *       unexpired role assignments of those roles. SUPER_ADMIN and ADMIN see the whole company.
 *     operationId: getRbacPermissionImpact
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: permissionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Impact retrieved ({ permission, directRoles, directRoleCount, potentiallyAffectedUserCount }).
 *       '400':
 *         description: Invalid permission ID.
 *       '404':
 *         description: Permission not found.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ permissionId: string }> }) => {
    try {
        const auth = await requirePermission(["rbac.permissions.read", "rbac.roles.read"], { all: true });
        if ("response" in auth) return auth.response;
        const { permissionId } = await params;
        if (!isUuid(permissionId)) return badRequest("Invalid permission ID");
        const permission = await pool.query("SELECT * FROM rbac.permissions WHERE id=$1", [permissionId]);
        if (!permission.rows[0]) return jsonResponse({ status: false, message: "Permission not found" }, 404);
        const roles = await pool.query(
            `SELECT ${ROLE_COLUMNS}
               FROM rbac.roles
              WHERE id IN (SELECT role_id FROM rbac.role_permissions WHERE permission_id = $1)
              ORDER BY name`,
            [permissionId],
        );
        const roleIds = roles.rows.map((r) => r.id);
        let users: Array<{ count: number }> = [];
        if (roleIds.length)
            users = (
                await pool.query(
                    `SELECT COUNT(*)::int AS count FROM rbac.user_roles WHERE role_id=ANY($1::uuid[]) AND is_active=TRUE AND (expires_at IS NULL OR expires_at>NOW())`,
                    [roleIds],
                )
            ).rows;
        return jsonResponse({
            status: true,
            message: "Permission impact retrieved successfully",
            data: {
                permission: permission.rows[0],
                directRoles: roles.rows,
                directRoleCount: roles.rows.length,
                potentiallyAffectedUserCount: users[0]?.count || 0,
            },
        });
    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500,
        );
    }
};
