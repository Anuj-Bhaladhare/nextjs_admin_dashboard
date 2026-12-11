import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, pool, ROLE_COLUMNS } from "../../../_lib";

// Get roles containing permission
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}/roles:
 *   get:
 *     tags: [RBAC]
 *     summary: Get roles containing a permission
 *     description: Roles that hold the permission directly (not through inheritance); SUPER_ADMIN and ADMIN see all.
 *     operationId: getRbacPermissionRoles
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: permissionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Roles retrieved successfully (empty list when no role has it or the permission does not exist).
 *       '400':
 *         description: Invalid permission ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ permissionId: string }> }) => {
    try {
        const auth = await requirePermission(["rbac.permissions.read", "rbac.roles.read"], { all: true });
        if ("response" in auth) return auth.response;
        const { permissionId } = await params;
        if (!isUuid(permissionId)) return badRequest("Invalid permission ID");
        const result = await pool.query(
            `SELECT ${ROLE_COLUMNS}
               FROM rbac.roles
              WHERE id IN (SELECT role_id FROM rbac.role_permissions WHERE permission_id = $1)
              ORDER BY name`,
            [permissionId],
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
