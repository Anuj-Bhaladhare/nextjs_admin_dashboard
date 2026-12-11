import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../_lib";

// List permission grants
/**
 * @swagger
 * /api/rbac/permission-grants:
 *   get:
 *     tags: [RBAC]
 *     summary: List permission grants
 *     description: >
 *       Every grant of the company (which permission a delegator role may give to a target role). SUPER_ADMIN and
 *       ADMIN see all (ARCHITECTURE.md §9).
 *     operationId: listRbacPermissionGrants
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: delegatorRoleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: targetRoleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: permissionId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Permission grants retrieved successfully.
 *       '400':
 *         description: Invalid delegatorRoleId, targetRoleId or permissionId.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.permission_grants.read");
        if ("response" in auth) return auth.response;
        const conditions: string[] = [];
        const values: unknown[] = [];
        for (const [param, column] of [
            ["delegatorRoleId", "delegator_role_id"],
            ["targetRoleId", "target_role_id"],
            ["permissionId", "permission_id"],
        ] as const) {
            const id = request.nextUrl.searchParams.get(param);
            if (id) {
                if (!isUuid(id)) return badRequest(`Invalid ${param}`);
                values.push(id);
                conditions.push(`g.${column}=$${values.length}`);
            }
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const result = await pool.query(
            `SELECT g.*,dr.name delegator_role_name,tr.name target_role_name,p.name permission_name,p.code permission_code FROM rbac.role_permission_grants g JOIN rbac.roles dr ON dr.id=g.delegator_role_id JOIN rbac.roles tr ON tr.id=g.target_role_id JOIN rbac.permissions p ON p.id=g.permission_id ${where} ORDER BY g.created_at DESC`,
            values,
        );
        return jsonResponse({ status: true, message: "Permission grants retrieved successfully", data: result.rows });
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

// Create a permission grant
/**
 * @swagger
 * /api/rbac/permission-grants:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a permission grant
 *     description: >
 *       Lets the delegator role give the permission to the target role. Roles and permission must exist and be
 *       active. ADMIN cannot create grants that involve a system role.
 *     operationId: createRbacPermissionGrant
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [delegatorRoleId, targetRoleId, permissionId]
 *             properties:
 *               delegatorRoleId: { type: string, format: uuid }
 *               targetRoleId: { type: string, format: uuid, description: Must differ from delegatorRoleId. }
 *               permissionId: { type: string, format: uuid }
 *     responses:
 *       '201':
 *         description: Permission grant created successfully.
 *       '400':
 *         description: Invalid JSON or IDs, or a role or permission that is missing or inactive.
 *       '409':
 *         description: The grant already exists.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN with a system role.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.permission_grants.create");
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const { delegatorRoleId, targetRoleId, permissionId } = body;
        if (
            !isUuid(delegatorRoleId) ||
            !isUuid(targetRoleId) ||
            !isUuid(permissionId) ||
            delegatorRoleId === targetRoleId
        )
            return badRequest("Invalid permission grant IDs");
        const [roles, permission] = await Promise.all([
            pool.query("SELECT id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
                [delegatorRoleId, targetRoleId],
            ]),
            pool.query("SELECT id,is_active FROM rbac.permissions WHERE id=$1", [permissionId]),
        ]);
        if (roles.rows.length !== 2 || roles.rows.some((r) => !r.is_active) || !permission.rows[0]?.is_active)
            return badRequest("Roles and permission must be active");
        const dr = roles.rows.find((r) => r.id === delegatorRoleId);
        const tr = roles.rows.find((r) => r.id === targetRoleId);
        if (!isSuperAdmin(auth.user) && (dr.is_system || tr.is_system))
            return jsonResponse({ status: false, message: "ADMIN cannot grant system role authority" }, 403);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO rbac.role_permission_grants(delegator_role_id,target_role_id,permission_id,granted_by) VALUES($1,$2,$3,$4) RETURNING *`,
                [delegatorRoleId, targetRoleId, permissionId, auth.user.id],
            );
            await client.query("COMMIT");
            await audit(
                auth.user,
                "PERMISSION_GRANT_CREATED",
                "rbac.role_permission_grants",
                result.rows[0].id,
                null,
                result.rows[0],
            );
            return jsonResponse(
                { status: true, message: "Permission grant created successfully", data: result.rows[0] },
                201,
            );
        } catch (error) {
            await client.query("ROLLBACK");
            const e = error as { code?: string };
            if (e.code === "23505")
                return jsonResponse({ status: false, message: "Permission grant already exists" }, 409);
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
