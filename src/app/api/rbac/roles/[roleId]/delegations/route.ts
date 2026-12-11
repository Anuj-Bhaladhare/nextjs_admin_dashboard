import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, delegationColumns, isUuid, pool, roleVisibleTo } from "../../../_lib";

// View delegation rules for role
/**
 * @swagger
 * /api/rbac/roles/{roleId}/delegations:
 *   get:
 *     tags: [RBAC]
 *     summary: View delegation rules for a role
 *     operationId: listRbacRoleDelegations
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
 *           Delegation rules where the role is the delegator or the target (id, delegator_role_id, target_role_id,
 *           can_create_users, can_assign_role, can_manage_users, is_active, created_by, created_at,
 *           delegator_role_name, target_role_name).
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
        const auth = await requirePermission("rbac.delegations.read");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const result = await pool.query(
            `SELECT ${delegationColumns("d")},
                    dr.name AS delegator_role_name, tr.name AS target_role_name
               FROM rbac.role_delegations d
               JOIN rbac.roles dr ON dr.id = d.delegator_role_id
               JOIN rbac.roles tr ON tr.id = d.target_role_id
              WHERE d.delegator_role_id = $1 OR d.target_role_id = $1`,
            [roleId],
        );
        return jsonResponse({ status: true, message: "Delegation rules retrieved successfully", data: result.rows });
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
