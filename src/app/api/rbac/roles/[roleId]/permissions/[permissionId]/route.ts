import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, canModifyRole, isUuid, pool, roleVisibleTo } from "../../../../_lib";

// Remove one permission
/**
 * @swagger
 * /api/rbac/roles/{roleId}/permissions/{permissionId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Remove one permission from a role
 *     operationId: removeRbacRolePermission
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: permissionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Permission removed from the role successfully.
 *       '404':
 *         description: Role or permission not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (
    _request: NextRequest,
    { params }: { params: Promise<{ roleId: string; permissionId: string }> },
) => {
    try {
        const auth = await requirePermission("rbac.role_permissions.update");
        if ("response" in auth) return auth.response;
        const { roleId, permissionId } = await params;
        if (!isUuid(roleId) || !isUuid(permissionId)) return badRequest("Invalid role or permission ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        if (!canModifyRole(auth.user, role))
            return jsonResponse({ status: false, message: "System roles are protected" }, 403);
        const old = await pool.query("SELECT * FROM rbac.role_permissions WHERE role_id=$1 AND permission_id=$2", [
            roleId,
            permissionId,
        ]);
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Permission assignment not found" }, 404);
        await pool.query("DELETE FROM rbac.role_permissions WHERE role_id=$1 AND permission_id=$2", [
            roleId,
            permissionId,
        ]);
        await audit(auth.user, "ROLE_PERMISSION_REMOVED", "rbac.roles", roleId, old.rows[0], null);
        return jsonResponse(
            { status: true, message: "Permission removed successfully", data: { roleId, permissionId } },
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
