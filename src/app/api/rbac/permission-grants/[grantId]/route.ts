import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isUuid, pool, requireActor } from "../../_lib";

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
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Permission grant retrieved successfully.
 *       '404':
 *         description: Permission grant not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ grantId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { grantId } = await params;
        if (!isUuid(grantId)) return badRequest("Invalid grant ID");
        const values: unknown[] = [grantId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND dr.organization_id=$2 AND tr.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const result = await pool.query(
            `SELECT g.*,dr.name delegator_role_name,tr.name target_role_name,p.name permission_name,p.code permission_code FROM rbac.role_permission_grants g JOIN rbac.roles dr ON dr.id=g.delegator_role_id JOIN rbac.roles tr ON tr.id=g.target_role_id JOIN rbac.permissions p ON p.id=g.permission_id WHERE g.id=$1${scope}`,
            values,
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
 *     operationId: deleteRbacPermissionGrant
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: grantId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Permission grant removed successfully.
 *       '404':
 *         description: Permission grant not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ grantId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { grantId } = await params;
        if (!isUuid(grantId)) return badRequest("Invalid grant ID");
        const values: unknown[] = [grantId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND dr.organization_id=$2 AND tr.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const old = await pool.query(
            `SELECT g.* FROM rbac.role_permission_grants g JOIN rbac.roles dr ON dr.id=g.delegator_role_id JOIN rbac.roles tr ON tr.id=g.target_role_id WHERE g.id=$1${scope}`,
            values,
        );
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Permission grant not found" }, 404);
        await pool.query("DELETE FROM rbac.role_permission_grants WHERE id=$1", [grantId]);
        await audit(auth.actor, "PERMISSION_GRANT_REMOVED", "rbac.role_permission_grants", grantId, old.rows[0], null);
        return jsonResponse({ status: true, message: "Permission grant removed successfully", data: old.rows[0] });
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
