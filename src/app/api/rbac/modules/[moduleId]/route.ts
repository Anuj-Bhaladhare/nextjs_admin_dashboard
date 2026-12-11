import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../_lib";

// Get module details
/**
 * @swagger
 * /api/rbac/modules/{moduleId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get module details
 *     operationId: getRbacModule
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
 *         description: Module details retrieved successfully.
 *       '404':
 *         description: Module not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ moduleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.modules.read");
        if ("response" in auth) return auth.response;
        const { moduleId } = await params;
        if (!isUuid(moduleId)) return badRequest("Invalid module ID");
        const result = await pool.query("SELECT * FROM rbac.modules WHERE id = $1", [moduleId]);
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Module not found" }, 404);
        return jsonResponse({ status: true, message: "Module details retrieved successfully", data: result.rows[0] });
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

// Update module metadata
/**
 * @swagger
 * /api/rbac/modules/{moduleId}:
 *   patch:
 *     tags: [RBAC]
 *     summary: Update module metadata
 *     operationId: updateRbacModule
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
 *         description: Module metadata updated successfully.
 *       '400':
 *         description: Invalid module metadata.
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
        const oldResult = await pool.query("SELECT * FROM rbac.modules WHERE id = $1", [moduleId]);
        if (!oldResult.rows[0]) return jsonResponse({ status: false, message: "Module not found" }, 404);
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const allowed = ["name", "description", "parentId", "icon", "sortOrder"];
        if (Object.keys(body).some((key) => !allowed.includes(key))) return badRequest("Unknown module update field");
        let parentId = oldResult.rows[0].parent_id;
        if ("parentId" in body) {
            parentId = body.parentId;
            if (parentId !== null && (typeof parentId !== "string" || !isUuid(parentId)))
                return badRequest("Invalid parentId");
            if (parentId === moduleId) return badRequest("Module cannot be its own parent");
            if (parentId) {
                const parent = await pool.query("SELECT id FROM rbac.modules WHERE id = $1", [parentId]);
                if (!parent.rows[0]) return badRequest("Parent module not found");
            }
        }
        const name = "name" in body ? body.name : oldResult.rows[0].name;
        const description = "description" in body ? body.description : oldResult.rows[0].description;
        const icon = "icon" in body ? body.icon : oldResult.rows[0].icon;
        const sortOrder = "sortOrder" in body ? body.sortOrder : oldResult.rows[0].sort_order;
        if (typeof name !== "string" || !name.trim() || name.length > 150) return badRequest("Invalid module name");
        if (description !== null && typeof description !== "string") return badRequest("Invalid description");
        if (icon !== null && typeof icon !== "string") return badRequest("Invalid icon");
        if (!Number.isInteger(sortOrder)) return badRequest("Invalid sortOrder");
        const result = await pool.query(
            `UPDATE rbac.modules SET name=$1, description=$2, parent_id=$3, icon=$4, sort_order=$5, updated_at=NOW()
             WHERE id=$6 RETURNING *`,
            [name.trim(), description, parentId, icon, sortOrder, moduleId],
        );
        await audit(auth.user, "MODULE_UPDATED", "rbac.modules", moduleId, oldResult.rows[0], result.rows[0]);
        return jsonResponse({ status: true, message: "Module metadata updated successfully", data: result.rows[0] });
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
