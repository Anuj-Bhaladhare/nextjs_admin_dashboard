import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, roleVisibleTo } from "../../../_lib";

// View users assigned to role
/**
 * @swagger
 * /api/rbac/roles/{roleId}/users:
 *   get:
 *     tags: [RBAC]
 *     summary: View users assigned to a role
 *     operationId: listRbacRoleUsers
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: >
 *           Users with an active, unexpired assignment of the role (id, first_name, last_name, username, email,
 *           mobile, user_status, last_login_at, user_role_id, assigned_at, expires_at, assignment_active, assigned_by).
 *           Returns 404 when the role has no such users.
 *       '400':
 *         description: Invalid role ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.roles.read");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const response = await pool.query(
            `
                SELECT
                    u.id,
                    u.first_name,
                    u.last_name,
                    u.username,
                    u.email,
                    u.mobile,
                    u.status AS user_status,
                    u.last_login_at,
                    ur.id AS user_role_id,
                    ur.assigned_at,
                    ur.expires_at,
                    ur.is_active AS assignment_active,
                    ur.assigned_by
                FROM rbac.user_roles ur
                JOIN core.users u
                    ON u.id = ur.user_id
                WHERE ur.role_id = $1
                AND ur.is_active = TRUE
                AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
                ORDER BY u.first_name, u.last_name, u.email;
            `,
            [roleId],
        );

        if (response.rows.length === 0 || !response.rows) {
            return jsonResponse(
                {
                    status: false,
                    message: "No users found for the specified role",
                },
                404,
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Users retrieved successfully",
                data: response.rows,
            },
            200,
        );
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
