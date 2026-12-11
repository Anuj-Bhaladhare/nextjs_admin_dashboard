import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, roleVisibleTo } from "../../../_lib";

// Get complete role summary
/**
 * @swagger
 * /api/rbac/roles/{roleId}/summary:
 *   get:
 *     tags: [RBAC]
 *     summary: Get the complete role summary
 *     operationId: getRbacRoleSummary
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
 *         description: Role summary retrieved successfully.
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
        const [permissions, users, delegations, grants, parents, children] = await Promise.all([
            pool.query("SELECT COUNT(*)::int AS count FROM rbac.role_permissions WHERE role_id=$1", [roleId]),
            pool.query(
                "SELECT COUNT(*)::int AS count FROM rbac.user_roles WHERE role_id=$1 AND is_active=TRUE",
                roleId ? [roleId] : [],
            ),
            pool.query(
                "SELECT COUNT(*)::int AS count FROM rbac.role_delegations WHERE delegator_role_id=$1 OR target_role_id=$1",
                [roleId],
            ),
            pool.query(
                "SELECT COUNT(*)::int AS count FROM rbac.role_permission_grants WHERE delegator_role_id=$1 OR target_role_id=$1",
                [roleId],
            ),
            pool.query("SELECT parent_role_id FROM rbac.role_inheritance WHERE child_role_id=$1", [roleId]),
            pool.query("SELECT child_role_id FROM rbac.role_inheritance WHERE parent_role_id=$1", [roleId]),
        ]);
        return jsonResponse({
            status: true,
            message: "Role summary retrieved successfully",
            data: {
                role,
                permissionCount: permissions.rows[0].count,
                activeAssignedUserCount: users.rows[0].count,
                delegationCount: delegations.rows[0].count,
                permissionGrantCount: grants.rows[0].count,
                parentRoleIds: parents.rows.map((r) => r.parent_role_id),
                childRoleIds: children.rows.map((r) => r.child_role_id),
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
