import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool } from "../../_lib";

// Get grant detail
/**
 * @swagger
 * /api/rbac/permission-grants/{grantId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get permission grant details
 *     operationId: getRbacPermissionGrant
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: grantId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Permission grant retrieved (grant plus role names and permission name/code).
 *       '400':
 *         description: Invalid grant ID.
 *       '404':
 *         description: Permission grant not found.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ grantId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.permission_grants.read");
        if ("response" in auth) return auth.response;
        const { grantId } = await params;
        if (!isUuid(grantId)) return badRequest("Invalid grant ID");
        const result = await pool.query(
            `SELECT g.*,dr.name delegator_role_name,tr.name target_role_name,p.name permission_name,p.code permission_code FROM rbac.role_permission_grants g JOIN rbac.roles dr ON dr.id=g.delegator_role_id JOIN rbac.roles tr ON tr.id=g.target_role_id JOIN rbac.permissions p ON p.id=g.permission_id WHERE g.id=$1`,
            [grantId],
        );
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Permission grant not found" }, 404);
        return jsonResponse({ status: true, message: "Permission grant retrieved successfully", data: result.rows[0] });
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

// Remove permission grant
/**
 * @swagger
 * /api/rbac/permission-grants/{grantId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Remove a permission grant
 *     description: ADMIN cannot remove grants that involve a system role (ARCHITECTURE.md §9).
 *     operationId: deleteRbacPermissionGrant
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: grantId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Permission grant removed successfully.
 *       '400':
 *         description: Invalid grant ID.
 *       '404':
 *         description: Permission grant not found.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN on a grant that involves a system role.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ grantId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.permission_grants.delete");
        if ("response" in auth) return auth.response;
        const { grantId } = await params;
        if (!isUuid(grantId)) return badRequest("Invalid grant ID");
        const old = await pool.query(
            `SELECT g.*, (dr.is_system OR tr.is_system) AS involves_system_role
               FROM rbac.role_permission_grants g
               JOIN rbac.roles dr ON dr.id = g.delegator_role_id
               JOIN rbac.roles tr ON tr.id = g.target_role_id
              WHERE g.id = $1`,
            [grantId],
        );
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Permission grant not found" }, 404);
        const { involves_system_role: involvesSystemRole, ...grant } = old.rows[0];
        // Same rule as POST: ADMIN cannot change grants that involve a system role (ARCHITECTURE.md §9).
        if (!isSuperAdmin(auth.user) && involvesSystemRole)
            return jsonResponse({ status: false, message: "ADMIN cannot remove system role grants" }, 403);
        await pool.query("DELETE FROM rbac.role_permission_grants WHERE id=$1", [grantId]);
        await audit(auth.user, "PERMISSION_GRANT_REMOVED", "rbac.role_permission_grants", grantId, grant, null);
        return jsonResponse({ status: true, message: "Permission grant removed successfully", data: grant });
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
