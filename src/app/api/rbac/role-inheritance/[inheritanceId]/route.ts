import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool } from "../../_lib";

// Get relationship details
/**
 * @swagger
 * /api/rbac/role-inheritance/{inheritanceId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get role inheritance relationship details
 *     operationId: getRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: inheritanceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Inheritance relationship retrieved (plus parent_role_name, child_role_name).
 *       '400':
 *         description: Invalid inheritance ID.
 *       '404':
 *         description: Inheritance relationship not found.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ inheritanceId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.role_inheritance.read");
        if ("response" in auth) return auth.response;
        const { inheritanceId } = await params;
        if (!isUuid(inheritanceId)) return badRequest("Invalid inheritance ID");
        const result = await pool.query(
            `SELECT i.*,pr.name parent_role_name,cr.name child_role_name FROM rbac.role_inheritance i JOIN rbac.roles pr ON pr.id=i.parent_role_id JOIN rbac.roles cr ON cr.id=i.child_role_id WHERE i.id=$1`,
            [inheritanceId],
        );
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Inheritance relationship not found" }, 404);
        return jsonResponse({
            status: true,
            message: "Inheritance relationship retrieved successfully",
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

// Remove inheritance
/**
 * @swagger
 * /api/rbac/role-inheritance/{inheritanceId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Remove a role inheritance relationship
 *     description: ADMIN cannot remove inheritance that involves a system role (ARCHITECTURE.md §9).
 *     operationId: deleteRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: inheritanceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Inheritance relationship removed successfully.
 *       '400':
 *         description: Invalid inheritance ID.
 *       '404':
 *         description: Inheritance relationship not found.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN on a link that involves a system role.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ inheritanceId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.role_inheritance.delete");
        if ("response" in auth) return auth.response;
        const { inheritanceId } = await params;
        if (!isUuid(inheritanceId)) return badRequest("Invalid inheritance ID");
        const old = await pool.query(
            `SELECT i.*, (pr.is_system OR cr.is_system) AS involves_system_role
               FROM rbac.role_inheritance i
               JOIN rbac.roles pr ON pr.id = i.parent_role_id
               JOIN rbac.roles cr ON cr.id = i.child_role_id
              WHERE i.id = $1`,
            [inheritanceId],
        );
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Inheritance relationship not found" }, 404);
        const { involves_system_role: involvesSystemRole, ...link } = old.rows[0];
        // Same rule as POST: ADMIN cannot change inheritance that involves a system role (ARCHITECTURE.md §9).
        if (!isSuperAdmin(auth.user) && involvesSystemRole)
            return jsonResponse({ status: false, message: "ADMIN cannot remove inheritance with a system role" }, 403);
        await pool.query("DELETE FROM rbac.role_inheritance WHERE id=$1", [inheritanceId]);
        await audit(auth.user, "ROLE_INHERITANCE_REMOVED", "rbac.role_inheritance", inheritanceId, link, null);
        return jsonResponse({
            status: true,
            message: "Inheritance relationship removed successfully",
            data: link,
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
