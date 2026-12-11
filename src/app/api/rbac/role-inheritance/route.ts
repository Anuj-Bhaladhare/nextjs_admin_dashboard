import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pool, readJson } from "../_lib";

// List inheritance relationships
/**
 * @swagger
 * /api/rbac/role-inheritance:
 *   get:
 *     tags: [RBAC]
 *     summary: List role inheritance relationships
 *     description: Every inheritance link (the child role gets the parent role's permissions); SUPER_ADMIN and ADMIN see all.
 *     operationId: listRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: parentRoleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: childRoleId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Inheritance relationships retrieved successfully.
 *       '400':
 *         description: Invalid parentRoleId or childRoleId.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.role_inheritance.read");
        if ("response" in auth) return auth.response;
        const values: unknown[] = [];
        const conditions: string[] = [];
        for (const [param, column] of [
            ["parentRoleId", "parent_role_id"],
            ["childRoleId", "child_role_id"],
        ] as const) {
            const id = request.nextUrl.searchParams.get(param);
            if (id) {
                if (!isUuid(id)) return badRequest(`Invalid ${param}`);
                values.push(id);
                conditions.push(`i.${column}=$${values.length}`);
            }
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const result = await pool.query(
            `SELECT i.*,pr.name parent_role_name,cr.name child_role_name FROM rbac.role_inheritance i JOIN rbac.roles pr ON pr.id=i.parent_role_id JOIN rbac.roles cr ON cr.id=i.child_role_id ${where} ORDER BY i.created_at DESC`,
            values,
        );
        return jsonResponse({
            status: true,
            message: "Inheritance relationships retrieved successfully",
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

// Create inheritance relationship
/**
 * @swagger
 * /api/rbac/role-inheritance:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a role inheritance relationship
 *     description: >
 *       The child role inherits the parent role's permissions. Both roles must exist and be active; cycles are
 *       refused. ADMIN cannot link a system role (ARCHITECTURE.md §9).
 *     operationId: createRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [parentRoleId, childRoleId]
 *             properties:
 *               parentRoleId: { type: string, format: uuid }
 *               childRoleId: { type: string, format: uuid, description: Must differ from parentRoleId. }
 *     responses:
 *       '201':
 *         description: Inheritance relationship created successfully.
 *       '400':
 *         description: Invalid JSON or IDs, self inheritance, or a role that is missing or inactive.
 *       '409':
 *         description: The relationship already exists, or it would create a cycle.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN with a system role.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.role_inheritance.create");
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const parentRoleId = body.parentRoleId,
            childRoleId = body.childRoleId;
        if (!isUuid(parentRoleId) || !isUuid(childRoleId) || parentRoleId === childRoleId)
            return badRequest("Invalid or self inheritance relationship");
        const roles = await pool.query("SELECT id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
            [parentRoleId, childRoleId],
        ]);
        const parent = roles.rows.find((r) => r.id === parentRoleId),
            child = roles.rows.find((r) => r.id === childRoleId);
        if (!parent || !child || !parent.is_active || !child.is_active)
            return badRequest("Parent and child roles must exist and be active");
        if (!isSuperAdmin(auth.user) && (parent.is_system || child.is_system))
            return jsonResponse({ status: false, message: "ADMIN cannot create inheritance with a system role" }, 403);
        const cycle = await pool.query(
            // A new link (parent P, child C) is a cycle when C is already an ancestor of P: walk up from P.
            // UNION (not UNION ALL) ends the walk even if the table already holds a cycle.
            `WITH RECURSIVE ancestors AS (
                 SELECT $1::uuid AS role_id
                 UNION
                 SELECT i.parent_role_id
                   FROM rbac.role_inheritance i
                   JOIN ancestors a ON i.child_role_id = a.role_id
             )
             SELECT 1 FROM ancestors WHERE role_id = $2 LIMIT 1`,
            [parentRoleId, childRoleId],
        );
        if (cycle.rows[0]) return jsonResponse({ status: false, message: "Inheritance cycle detected" }, 409);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                "INSERT INTO rbac.role_inheritance(parent_role_id,child_role_id) VALUES($1,$2) RETURNING *",
                [parentRoleId, childRoleId],
            );
            await client.query("COMMIT");
            await audit(
                auth.user,
                "ROLE_INHERITANCE_CREATED",
                "rbac.role_inheritance",
                result.rows[0].id,
                null,
                result.rows[0],
            );
            return jsonResponse(
                { status: true, message: "Inheritance relationship created successfully", data: result.rows[0] },
                201,
            );
        } catch (error) {
            await client.query("ROLLBACK");
            const e = error as { code?: string };
            if (e.code === "23505")
                return jsonResponse({ status: false, message: "Inheritance relationship already exists" }, 409);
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
