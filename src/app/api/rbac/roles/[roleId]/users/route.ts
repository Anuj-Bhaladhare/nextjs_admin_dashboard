
import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";

const pool = getPostgresPool();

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
 *         description: Users assigned to the role retrieved successfully.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (
    request: NextRequest,
    {  params }: { params: Promise<{ roleId: string }> }
) => {
    try {

        const { roleId } = await params;

        if (!roleId) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role ID is required"
                },
                400
            );
        }

        // check user is authenticated
        const user = await getCurrentUser();
        if (!user) {
            return jsonResponse( { status: false, message: "Unauthorized" }, 401 );
        }

        if (!["ADMIN", "SUPER ADMIN"].includes(user.role)) {
            return jsonResponse( { status: false, message: "Forbidden" }, 403 );
        }

        // Fetch users assigned to the role from the database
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
                    ur.organization_id,
                    o.name AS organization_name,
                    ur.assigned_at,
                    ur.expires_at,
                    ur.is_active AS assignment_active,
                    ur.assigned_by
                FROM rbac.user_roles ur
                JOIN core.users u
                    ON u.id = ur.user_id
                LEFT JOIN core.organizations o
                    ON o.id = ur.organization_id
                WHERE ur.role_id = $1
                AND ur.is_active = TRUE
                AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
                ORDER BY u.first_name, u.last_name, u.email;
            `,
            [roleId]
        );

        if (response.rows.length === 0 || !response.rows) {
            return jsonResponse(
                {
                    status: false,
                    message: "No users found for the specified role"
                },
                404
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Users retrieved successfully",
                data: response.rows
            },
            200
        );

    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            }, 
            500
        );
    }
}
