import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../../_lib";

// Activate/deactivate module
/**
 * @swagger
 * /api/rbac/modules/{moduleId}/status:
 *   patch:
 *     tags: [RBAC]
 *     summary: Activate or deactivate a module
 *     operationId: updateRbacModuleStatus
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: moduleId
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
 *         description: Module status updated successfully.
 *       '400':
 *         description: Invalid status.
 *       '404':
 *         description: Module not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async (request: NextRequest, { params }: { params: Promise<{ moduleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.modules.update");
        if ("response" in auth) return auth.response;
        if (!isSuperAdmin(auth.user)) return jsonResponse({ status: false, message: "Forbidden" }, 403);
        const { moduleId } = await params;
        if (!isUuid(moduleId)) return badRequest("Invalid module ID");
        const body = await readJson(request);
        if (!body || typeof body.isActive !== "boolean") return badRequest("isActive must be a boolean");
        const oldResult = await pool.query("SELECT * FROM rbac.modules WHERE id=$1", [moduleId]);
        if (!oldResult.rows[0]) return jsonResponse({ status: false, message: "Module not found" }, 404);
        const result = await pool.query(
            "UPDATE rbac.modules SET is_active=$1, updated_at=NOW() WHERE id=$2 RETURNING *",
            [body.isActive, moduleId],
        );
        await audit(auth.user, "MODULE_STATUS_UPDATED", "rbac.modules", moduleId, oldResult.rows[0], result.rows[0]);
        return jsonResponse({ status: true, message: "Module status updated successfully", data: result.rows[0] });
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
