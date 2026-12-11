import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isUuid, pool, readJson, roleVisibleTo, validatePermissionAssignment } from "../../../_lib";

// List assigned permissions
/**
 * @swagger
 * /api/rbac/roles/{roleId}/permissions:
 *   get:
 *     tags: [RBAC]
 *     summary: List the role's direct permissions
 *     description: Covers both direct-permission and assigned-permission listings for this role.
 *     operationId: listRbacRolePermissions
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
 *         description: Role permissions retrieved successfully.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.roles.read");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const result = await pool.query(
            `SELECT p.*,rp.created_at,rp.granted_by FROM rbac.role_permissions rp JOIN rbac.permissions p ON p.id=rp.permission_id WHERE rp.role_id=$1 ORDER BY p.name`,
            [roleId],
        );
        return jsonResponse({ status: true, message: "Direct permissions retrieved successfully", data: result.rows });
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

// Replace the role's permission set
/**
 * @swagger
 * /api/rbac/roles/{roleId}/permissions:
 *   put:
 *     tags: [RBAC]
 *     summary: Replace the role's permission set
 *     operationId: replaceRbacRolePermissions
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
 *         description: Role permission set replaced successfully.
 *       '400':
 *         description: Invalid permission set.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const PUT = async (request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.role_permissions.update");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const body = await readJson(request);
        if (!body || !Array.isArray(body.permissionIds) || body.permissionIds.length > 500)
            return badRequest("permissionIds must be an array of at most 500 IDs");
        const ids = body.permissionIds as unknown[];
        if (!ids.every((id) => typeof id === "string")) return badRequest("Invalid permissionIds");
        const validation = await validatePermissionAssignment(auth.user, roleId, ids as string[]);
        if (!validation.valid)
            return jsonResponse(
                { status: false, message: "Permission assignment validation failed", data: validation },
                400,
            );
        if (!ids.length) {
            /* allowed replacement to empty */
        }
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const before = await client.query("SELECT permission_id FROM rbac.role_permissions WHERE role_id=$1", [
                roleId,
            ]);
            await client.query("DELETE FROM rbac.role_permissions WHERE role_id=$1", [roleId]);
            for (const id of ids as string[])
                await client.query(
                    "INSERT INTO rbac.role_permissions(role_id,permission_id,granted_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
                    [roleId, id, auth.user.id],
                );
            await client.query("COMMIT");
            await audit(auth.user, "ROLE_PERMISSIONS_REPLACED", "rbac.roles", roleId, before.rows, ids);
            return jsonResponse(
                {
                    status: true,
                    message: "Role permissions replaced successfully",
                    data: { roleId, permissionIds: [...new Set(ids)] },
                },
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

// Add permissions to role
/**
 * @swagger
 * /api/rbac/roles/{roleId}/permissions:
 *   post:
 *     tags: [RBAC]
 *     summary: Add permissions to a role
 *     operationId: addRbacRolePermissions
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
 *         description: Permissions added to the role successfully.
 *       '400':
 *         description: Invalid permission data.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.role_permissions.update");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const body = await readJson(request);
        if (!body || !Array.isArray(body.permissionIds) || body.permissionIds.length > 500)
            return badRequest("permissionIds must be an array of at most 500 IDs");
        const ids = body.permissionIds as unknown[];
        if (!ids.every((id) => typeof id === "string")) return badRequest("Invalid permissionIds");
        const validation = await validatePermissionAssignment(auth.user, roleId, ids as string[]);
        if (!validation.valid)
            return jsonResponse(
                { status: false, message: "Permission assignment validation failed", data: validation },
                400,
            );
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            for (const id of ids as string[])
                await client.query(
                    "INSERT INTO rbac.role_permissions(role_id,permission_id,granted_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
                    [roleId, id, auth.user.id],
                );
            await client.query("COMMIT");
            await audit(auth.user, "ROLE_PERMISSIONS_ADDED", "rbac.roles", roleId, null, ids);
            return jsonResponse(
                {
                    status: true,
                    message: "Permissions added successfully",
                    data: { roleId, permissionIds: [...new Set(ids)] },
                },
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
