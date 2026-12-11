import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../_lib";

// Get permission details
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get permission details
 *     operationId: getRbacPermission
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
 *         description: Permission details retrieved successfully.
 *       '404':
 *         description: Permission not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ permissionId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.permissions.read");
        if ("response" in auth) return auth.response;
        const { permissionId } = await params;
        if (!isUuid(permissionId)) return badRequest("Invalid permission ID");
        const result = await pool.query(
            `SELECT p.*,m.name AS module_name,m.code AS module_code,m.is_active AS module_is_active FROM rbac.permissions p JOIN rbac.modules m ON m.id=p.module_id WHERE p.id=$1`,
            [permissionId],
        );
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Permission not found" }, 404);
        return jsonResponse({
            status: true,
            message: "Permission details retrieved successfully",
            data: result.rows[0],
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

// Update permission metadata
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}:
 *   patch:
 *     tags: [RBAC]
 *     summary: Update permission metadata
 *     operationId: updateRbacPermission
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
 *         description: Permission metadata updated successfully.
 *       '400':
 *         description: Invalid permission metadata.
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
        if (!body) return badRequest("Invalid JSON request body");
        if (Object.keys(body).some((k) => !["name", "description", "moduleId", "code"].includes(k)))
            return badRequest("Unknown permission update field");
        const old = await pool.query("SELECT * FROM rbac.permissions WHERE id=$1", [permissionId]);
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Permission not found" }, 404);
        if ("code" in body) return badRequest("Permission code is immutable");
        let moduleId = old.rows[0].module_id;
        if ("moduleId" in body) {
            if (!isUuid(body.moduleId)) return badRequest("Invalid moduleId");
            moduleId = body.moduleId;
            const moduleRecord = await pool.query("SELECT id,is_active FROM rbac.modules WHERE id=$1", [moduleId]);
            if (!moduleRecord.rows[0] || !moduleRecord.rows[0].is_active)
                return badRequest("Target module not found or inactive");
        }
        const name = "name" in body ? body.name : old.rows[0].name;
        const description = "description" in body ? body.description : old.rows[0].description;
        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.length > 150 ||
            (description !== null && typeof description !== "string")
        )
            return badRequest("Invalid permission metadata");
        const result = await pool.query(
            "UPDATE rbac.permissions SET name=$1,description=$2,module_id=$3,updated_at=NOW() WHERE id=$4 RETURNING *",
            [name.trim(), description, moduleId, permissionId],
        );
        await audit(auth.user, "PERMISSION_UPDATED", "rbac.permissions", permissionId, old.rows[0], result.rows[0]);
        return jsonResponse({
            status: true,
            message: "Permission metadata updated successfully",
            data: result.rows[0],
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
