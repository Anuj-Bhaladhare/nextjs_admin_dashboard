import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { badRequest, isAdmin, isSuperAdmin, isUuid, pool, requireActor } from "../../../_lib";

// Get roles containing permission
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}/roles:
 *   get:
 *     tags: [RBAC]
 *     summary: Get roles containing a permission
 *     operationId: getRbacPermissionRoles
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: permissionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Roles containing the permission retrieved successfully.
 *       '404':
 *         description: Permission not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ permissionId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { permissionId } = await params;
        if (!isUuid(permissionId)) return badRequest("Invalid permission ID");
        const values: unknown[] = [permissionId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND r.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const result = await pool.query(
            `SELECT r.* FROM rbac.role_permissions rp JOIN rbac.roles r ON r.id=rp.role_id WHERE rp.permission_id=$1${scope} ORDER BY r.name`,
            values,
        );
        return jsonResponse({
            status: true,
            message: "Roles containing permission retrieved successfully",
            data: result.rows,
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
