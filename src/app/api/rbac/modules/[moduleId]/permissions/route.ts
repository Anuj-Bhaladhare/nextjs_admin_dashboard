import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pagination, pool } from "../../../_lib";

// List permissions belonging to a module
/**
 * @swagger
 * /api/rbac/modules/{moduleId}/permissions:
 *   get:
 *     tags: [RBAC]
 *     summary: List permissions belonging to a module
 *     operationId: listRbacModulePermissions
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: moduleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Module permissions retrieved successfully.
 *       '404':
 *         description: Module not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest, { params }: { params: Promise<{ moduleId: string }> }) => {
    try {
        const auth = await requirePermission(["rbac.modules.read", "rbac.permissions.read"], { all: true });
        if ("response" in auth) return auth.response;
        const { moduleId } = await params;
        if (!isUuid(moduleId)) return badRequest("Invalid module ID");
        const { page, limit, offset } = pagination(request);
        const moduleRecord = await pool.query("SELECT id FROM rbac.modules WHERE id=$1", [moduleId]);
        if (!moduleRecord.rows[0]) return jsonResponse({ status: false, message: "Module not found" }, 404);
        const [rows, count] = await Promise.all([
            pool.query("SELECT * FROM rbac.permissions WHERE module_id=$1 ORDER BY name ASC LIMIT $2 OFFSET $3", [
                moduleId,
                limit,
                offset,
            ]),
            pool.query("SELECT COUNT(*)::int AS count FROM rbac.permissions WHERE module_id=$1", [moduleId]),
        ]);
        return jsonResponse({
            status: true,
            message: "Module permissions retrieved successfully",
            data: rows.rows,
            pagination: { page, limit, total: count.rows[0].count },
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
