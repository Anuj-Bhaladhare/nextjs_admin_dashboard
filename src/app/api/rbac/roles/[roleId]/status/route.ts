import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson, ROLE_COLUMNS, roleVisibleTo } from "../../../_lib";

// Activate/deactivate role
/**
 * @swagger
 * /api/rbac/roles/{roleId}/status:
 *   patch:
 *     tags: [RBAC]
 *     summary: Activate or deactivate a role
 *     operationId: updateRbacRoleStatus
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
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
 *         description: Role status updated successfully.
 *       '400':
 *         description: Invalid status.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async (request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.roles.update");
        if ("response" in auth) return auth.response;

        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");

        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);

        if (role.is_system && !isSuperAdmin(auth.user))
            return jsonResponse({ status: false, message: "System roles are protected" }, 403);

        const body = await readJson(request);
        if (!body || typeof body.isActive !== "boolean") return badRequest("isActive must be a boolean");

        const result = await pool.query(
            `UPDATE rbac.roles SET is_active=$1,updated_by=$2,updated_at=NOW() WHERE id=$3 RETURNING ${ROLE_COLUMNS}`,
            [body.isActive, auth.user.id, roleId],
        );

        await audit(auth.user, "ROLE_STATUS_UPDATED", "rbac.roles", roleId, role, result.rows[0]);

        const assigned = await pool.query(
            "SELECT COUNT(*)::int AS count FROM rbac.user_roles WHERE role_id=$1 AND is_active=TRUE",
            [roleId],
        );

        return jsonResponse(
            {
                status: true,
                message: "Role status updated successfully",
                data: { ...result.rows[0], assignedUserCount: assigned.rows[0].count },
            },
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
