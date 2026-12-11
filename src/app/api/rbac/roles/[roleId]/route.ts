import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, canModifyRole, isUuid, pool, readJson, ROLE_COLUMNS, roleVisibleTo } from "../../_lib";

// Get role details
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get role details
 *     operationId: getRbacRole
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Role details retrieved successfully (role fields plus `permissionCount`, `assignedUserCount`).
 *       '400':
 *         description: Invalid role ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (
    _request: NextRequest,
    { params }: { params: Promise<{ roleId: string }> },
): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.roles.read");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const [permissions, users] = await Promise.all([
            pool.query("SELECT COUNT(*)::int AS count FROM rbac.role_permissions WHERE role_id=$1", [roleId]),
            pool.query("SELECT COUNT(*)::int AS count FROM rbac.user_roles WHERE role_id=$1 AND is_active=TRUE", [
                roleId,
            ]),
        ]);
        return jsonResponse(
            {
                status: true,
                message: "Role details retrieved successfully",
                data: { ...role, permissionCount: permissions.rows[0].count, assignedUserCount: users.rows[0].count },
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

// Update role metadata
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   patch:
 *     tags: [RBAC]
 *     summary: Update role metadata
 *     description: SUPER_ADMIN may update any role; ADMIN only non-system roles (ARCHITECTURE.md §9).
 *     operationId: updateRbacRole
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
 *             additionalProperties: false
 *             properties:
 *               name: { type: string, maxLength: 150 }
 *               description: { type: string, nullable: true }
 *     responses:
 *       '200':
 *         description: Role metadata updated successfully.
 *       '400':
 *         description: Invalid role ID or metadata, or an unknown field.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN on a system role.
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
        const old = await roleVisibleTo(auth.user, roleId);
        if (!old) return jsonResponse({ status: false, message: "Role not found" }, 404);
        if (!canModifyRole(auth.user, old))
            return jsonResponse({ status: false, message: "System roles are protected" }, 403);
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        if (Object.keys(body).some((k) => !["name", "description"].includes(k)))
            return badRequest("Unknown role update field");
        const name = "name" in body ? body.name : old.name;
        const description = "description" in body ? body.description : old.description;
        if (typeof name !== "string" || !name.trim() || name.length > 150) return badRequest("Invalid role name");
        if (description !== null && description !== undefined && typeof description !== "string")
            return badRequest("Invalid description");
        const result = await pool.query(
            `UPDATE rbac.roles SET name=$1,description=$2,updated_by=$3,updated_at=NOW() WHERE id=$4
             RETURNING ${ROLE_COLUMNS}`,
            [name.trim(), description ?? null, auth.user.id, roleId],
        );
        await audit(auth.user, "ROLE_UPDATED", "rbac.roles", roleId, old, result.rows[0]);
        return jsonResponse({ status: true, message: "Role metadata updated successfully", data: result.rows[0] }, 200);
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

// Delete custom role
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Delete a custom role
 *     description: >
 *       Deletes a CUSTOM role that has no users, delegations, grants or inheritance links. System roles
 *       cannot be deleted. SUPER_ADMIN and ADMIN may delete custom roles.
 *     operationId: deleteRbacRole
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Custom role deleted successfully.
 *       '400':
 *         description: Invalid role ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '404':
 *         description: Role not found.
 *       '409':
 *         description: System role, or the role still has dependencies.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.roles.delete");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        if (role.is_system || role.role_type === "SYSTEM")
            return jsonResponse({ status: false, message: "System roles cannot be deleted" }, 409);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const deps = await client.query(
                `SELECT
                    (SELECT COUNT(*) FROM rbac.user_roles WHERE role_id=$1) AS users,
                    (SELECT COUNT(*) FROM rbac.role_delegations WHERE delegator_role_id=$1 OR target_role_id=$1) AS delegations,
                    (SELECT COUNT(*) FROM rbac.role_permission_grants WHERE delegator_role_id=$1 OR target_role_id=$1) AS grants,
                    (SELECT COUNT(*) FROM rbac.role_inheritance WHERE parent_role_id=$1 OR child_role_id=$1) AS inheritance`,
                [roleId],
            );
            const d = deps.rows[0];
            if (Number(d.users) || Number(d.delegations) || Number(d.grants) || Number(d.inheritance)) {
                await client.query("ROLLBACK");
                return jsonResponse(
                    { status: false, message: "Role has dependencies and cannot be deleted", data: d },
                    409,
                );
            }
            await client.query("DELETE FROM rbac.role_permissions WHERE role_id=$1", [roleId]);
            const deleted = await client.query(`DELETE FROM rbac.roles WHERE id=$1 RETURNING ${ROLE_COLUMNS}`, [
                roleId,
            ]);
            await client.query("COMMIT");
            await audit(auth.user, "ROLE_DELETED", "rbac.roles", roleId, role, deleted.rows[0]);
            return jsonResponse(
                { status: true, message: "Custom role deleted successfully", data: deleted.rows[0] },
                200,
            );
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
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
