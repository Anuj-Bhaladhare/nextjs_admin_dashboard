import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, roleVisibleTo } from "../../../_lib";

// Get effective permissions
/**
 * @swagger
 * /api/rbac/roles/{roleId}/effective-permissions:
 *   get:
 *     tags: [RBAC]
 *     summary: Get effective permissions for a role
 *     operationId: getRbacRoleEffectivePermissions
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
 *         description: Effective permissions retrieved successfully.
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
        const direct = await pool.query(
            `SELECT p.* FROM rbac.role_permissions rp JOIN rbac.permissions p ON p.id=rp.permission_id WHERE rp.role_id=$1 AND p.is_active=TRUE`,
            [roleId],
        );
        const inherited = await pool.query(
            `WITH RECURSIVE descendants AS (
               SELECT parent_role_id,child_role_id,1 AS depth FROM rbac.role_inheritance WHERE child_role_id=$1
               UNION ALL
               SELECT i.parent_role_id,i.child_role_id,d.depth+1 FROM rbac.role_inheritance i JOIN descendants d ON i.child_role_id=d.parent_role_id WHERE d.depth<20
             )
             SELECT DISTINCT p.* FROM descendants d JOIN rbac.role_permissions rp ON rp.role_id=d.parent_role_id JOIN rbac.permissions p ON p.id=rp.permission_id WHERE p.is_active=TRUE`,
            [roleId],
        );
        const map = new Map<string, unknown>();
        direct.rows.forEach((r) => map.set(r.id, r));
        inherited.rows.forEach((r) => map.set(r.id, r));
        return jsonResponse({
            status: true,
            message: "Effective permissions retrieved successfully",
            data: {
                roleId,
                directPermissions: direct.rows,
                inheritedPermissions: inherited.rows,
                effectivePermissions: [...map.values()],
                permissionCount: map.size,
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
