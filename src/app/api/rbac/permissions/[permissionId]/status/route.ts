import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../../_lib";

// Activate/deactivate permission
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}/status:
 *   patch:
 *     tags: [RBAC]
 *     summary: Activate or deactivate a permission
 *     operationId: updateRbacPermissionStatus
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: permissionId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *     responses:
 *       '200':
 *         description: Permission status updated successfully.
 *       '400':
 *         description: Invalid status.
 *       '404':
 *         description: Permission not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async (request: NextRequest, { params }: { params: Promise<{ permissionId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.permissions.update");
        if ("response" in auth) return auth.response;
        if (!isSuperAdmin(auth.user)) return jsonResponse({ status: false, message: "Forbidden" }, 403);
        const { permissionId } = await params;
        if (!isUuid(permissionId)) return badRequest("Invalid permission ID");
        const body = await readJson(request);
        if (!body || typeof body.isActive !== "boolean") return badRequest("isActive must be a boolean");
        const old = await pool.query("SELECT * FROM rbac.permissions WHERE id=$1", [permissionId]);
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Permission not found" }, 404);
        const result = await pool.query(
            "UPDATE rbac.permissions SET is_active=$1,updated_at=NOW() WHERE id=$2 RETURNING *",
            [body.isActive, permissionId],
        );
        await audit(
            auth.user,
            "PERMISSION_STATUS_UPDATED",
            "rbac.permissions",
            permissionId,
            old.rows[0],
            result.rows[0],
        );
        return jsonResponse({ status: true, message: "Permission status updated successfully", data: result.rows[0] });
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
