import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isUuid, pool, readJson, requireActor } from "../_lib";

// List inheritance relationships
/**
 * @swagger
 * /api/rbac/role-inheritance:
 *   get:
 *     tags: [RBAC]
 *     summary: List role inheritance relationships
 *     operationId: listRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Role inheritance relationships retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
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
        if (isAdmin(auth.actor)) {
            values.push(auth.actor.organization_id);
            conditions.push(`pr.organization_id=$${values.length}`);
            conditions.push(`cr.organization_id=$${values.length}`);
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
 *     operationId: createRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *     responses:
 *       '201':
 *         description: Role inheritance relationship created successfully.
 *       '400':
 *         description: Invalid inheritance relationship.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const parentRoleId = body.parentRoleId,
            childRoleId = body.childRoleId;
        if (!isUuid(parentRoleId) || !isUuid(childRoleId) || parentRoleId === childRoleId)
            return badRequest("Invalid or self inheritance relationship");
        const roles = await pool.query(
            "SELECT id,organization_id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])",
            [[parentRoleId, childRoleId]],
        );
        const parent = roles.rows.find((r) => r.id === parentRoleId),
            child = roles.rows.find((r) => r.id === childRoleId);
        if (!parent || !child || !parent.is_active || !child.is_active)
            return badRequest("Parent and child roles must exist and be active");
        if (parent.organization_id !== child.organization_id)
            return badRequest("Cross-organization inheritance is not allowed");
        if (
            isAdmin(auth.actor) &&
            (parent.organization_id !== auth.actor.organization_id || parent.is_system || child.is_system)
        )
            return jsonResponse({ status: false, message: "Forbidden inheritance scope or system role" }, 403);
        const cycle = await pool.query(
            `WITH RECURSIVE path AS (SELECT $1::uuid AS role_id UNION ALL SELECT i.parent_role_id FROM rbac.role_inheritance i JOIN path p ON i.child_role_id=p.role_id WHERE p.role_id<>$1) SELECT 1 FROM path WHERE role_id=$2 LIMIT 1`,
            [childRoleId, parentRoleId],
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
                auth.actor,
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
