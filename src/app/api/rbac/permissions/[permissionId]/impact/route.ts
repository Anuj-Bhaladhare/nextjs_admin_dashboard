import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { badRequest, isAdmin, isUuid, pool, requireActor } from "../../../_lib";

// Analyze permission impact
/**
 * @swagger
 * /api/rbac/permissions/{permissionId}/impact:
 *   get:
 *     tags: [RBAC]
 *     summary: Analyze permission impact
 *     operationId: getRbacPermissionImpact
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
 *         description: Permission impact analysis retrieved successfully.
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
        const permission = await pool.query("SELECT * FROM rbac.permissions WHERE id=$1", [permissionId]);
        if (!permission.rows[0]) return jsonResponse({ status: false, message: "Permission not found" }, 404);
        const scope = isAdmin(auth.actor) ? ` AND r.organization_id=$2` : "";
        const values: unknown[] = isAdmin(auth.actor) ? [permissionId, auth.actor.organization_id] : [permissionId];
        const roles = await pool.query(
            `SELECT r.* FROM rbac.role_permissions rp JOIN rbac.roles r ON r.id=rp.role_id WHERE rp.permission_id=$1${scope}`,
            values,
        );
        const roleIds = roles.rows.map((r) => r.id);
        let users: Array<{ count: number }> = [];
        if (roleIds.length)
            users = (
                await pool.query(
                    `SELECT COUNT(*)::int AS count FROM rbac.user_roles WHERE role_id=ANY($1::uuid[]) AND is_active=TRUE AND (expires_at IS NULL OR expires_at>NOW())`,
                    [roleIds],
                )
            ).rows;
        return jsonResponse({
            status: true,
            message: "Permission impact retrieved successfully",
            data: {
                permission: permission.rows[0],
                directRoles: roles.rows,
                directRoleCount: roles.rows.length,
                potentiallyAffectedUserCount: users[0]?.count || 0,
            },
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
