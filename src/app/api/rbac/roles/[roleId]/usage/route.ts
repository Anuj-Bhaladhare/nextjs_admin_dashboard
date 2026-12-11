import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, roleVisibleTo } from "../../../_lib";

// View role usage and dependencies
/**
 * @swagger
 * /api/rbac/roles/{roleId}/usage:
 *   get:
 *     tags: [RBAC]
 *     summary: View role usage and dependencies
 *     operationId: getRbacRoleUsage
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
 *         description: Role usage and dependencies retrieved successfully.
 *       '400':
 *         description: Invalid role ID.
 *       '401':
 *         description: Unauthorized.
 *       '403':
 *         description: Forbidden.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (
    _request: NextRequest,
    { params }: { params: Promise<{ roleId: string }> },
): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.roles.read");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);

        const response = await pool.query(
            `
                WITH RECURSIVE inherited_roles(role_id) AS (
                    SELECT parent_role_id
                    FROM rbac.role_inheritance
                    WHERE child_role_id = $1

                    UNION

                    SELECT ri.parent_role_id
                    FROM rbac.role_inheritance ri
                    JOIN inherited_roles ir
                        ON ri.child_role_id = ir.role_id
                )
                SELECT
                    r.id AS role_id,
                    (
                        SELECT COUNT(DISTINCT ur.user_id)::int
                        FROM rbac.user_roles ur
                        WHERE ur.role_id = r.id
                    ) AS assigned_user_count,
                    (
                        SELECT COUNT(*)::int
                        FROM rbac.user_roles ur
                        WHERE ur.role_id = r.id
                          AND ur.is_active = TRUE
                          AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
                    ) AS active_assignment_count,
                    (
                        SELECT COUNT(*)::int
                        FROM rbac.role_permissions rp
                        WHERE rp.role_id = r.id
                    ) AS direct_permission_count,
                    (
                        SELECT COUNT(DISTINCT inherited_permission.permission_id)::int
                        FROM inherited_roles ir
                        JOIN rbac.role_permissions inherited_permission
                            ON inherited_permission.role_id = ir.role_id
                        WHERE NOT EXISTS (
                            SELECT 1
                            FROM rbac.role_permissions direct_permission
                            WHERE direct_permission.role_id = r.id
                              AND direct_permission.permission_id = inherited_permission.permission_id
                        )
                    ) AS inherited_permission_count,
                    (
                        SELECT COUNT(*)::int
                        FROM rbac.role_delegations rd
                        WHERE rd.delegator_role_id = r.id
                           OR rd.target_role_id = r.id
                    ) AS delegation_relationship_count,
                    (
                        SELECT COUNT(*)::int
                        FROM rbac.role_inheritance ri
                        WHERE ri.parent_role_id = r.id
                           OR ri.child_role_id = r.id
                    ) AS inheritance_relationship_count
                FROM rbac.roles r
                WHERE r.id = $1
            `,
            [roleId],
        );

        if (response.rows.length === 0) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role not found",
                },
                404,
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Role usage and dependencies retrieved successfully",
                data: response.rows[0],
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
