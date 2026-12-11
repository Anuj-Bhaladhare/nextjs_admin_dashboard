import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isUuid, pagination, pool, readJson, requireActor } from "../_lib";

// List delegation rules
/**
 * @swagger
 * /api/rbac/delegations:
 *   get:
 *     tags: [RBAC]
 *     summary: List delegation rules
 *     operationId: listRbacDelegations
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Delegation rules retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const conditions: string[] = [];
        const values: unknown[] = [];
        if (isAdmin(auth.actor)) {
            values.push(auth.actor.organization_id);
            conditions.push(`d.organization_id=$${values.length}`);
        } else if (request.nextUrl.searchParams.get("organizationId")) {
            const id = request.nextUrl.searchParams.get("organizationId")!;
            if (!isUuid(id)) return badRequest("Invalid organizationId");
            values.push(id);
            conditions.push(`d.organization_id=$${values.length}`);
        }
        for (const [param, column] of [
            ["delegatorRoleId", "delegator_role_id"],
            ["targetRoleId", "target_role_id"],
        ] as const) {
            const id = request.nextUrl.searchParams.get(param);
            if (id) {
                if (!isUuid(id)) return badRequest(`Invalid ${param}`);
                values.push(id);
                conditions.push(`d.${column}=$${values.length}`);
            }
        }
        const active = request.nextUrl.searchParams.get("isActive");
        if (active === "true" || active === "false") {
            values.push(active === "true");
            conditions.push(`d.is_active=$${values.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        values.push(limit, offset);
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT d.*,dr.name delegator_role_name,tr.name target_role_name FROM rbac.role_delegations d JOIN rbac.roles dr ON dr.id=d.delegator_role_id JOIN rbac.roles tr ON tr.id=d.target_role_id ${where} ORDER BY d.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(`SELECT COUNT(*)::int AS count FROM rbac.role_delegations d ${where}`, values.slice(0, -2)),
        ]);
        return jsonResponse({
            status: true,
            message: "Delegation rules retrieved successfully",
            data: rows.rows,
            pagination: { page, limit, total: count.rows[0].count },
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

// Create a delegation rule
/**
 * @swagger
 * /api/rbac/delegations:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a delegation rule
 *     operationId: createRbacDelegation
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
 *         description: Delegation rule created successfully.
 *       '400':
 *         description: Invalid delegation rule.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        let organizationId: string | null;
        if (isAdmin(auth.actor)) {
            organizationId = auth.actor.organization_id;
            if (!organizationId)
                return jsonResponse({ status: false, message: "Organization context is missing" }, 403);
        } else {
            organizationId = typeof body.organizationId === "string" ? body.organizationId : null;
            if (!organizationId || !isUuid(organizationId)) return badRequest("Invalid organizationId");
        }
        const delegatorRoleId = body.delegatorRoleId,
            targetRoleId = body.targetRoleId;
        if (!isUuid(delegatorRoleId) || !isUuid(targetRoleId) || delegatorRoleId === targetRoleId)
            return badRequest("Invalid delegation role IDs");
        const roles = await pool.query(
            "SELECT id,organization_id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])",
            [[delegatorRoleId, targetRoleId]],
        );
        const roleMap = new Map(roles.rows.map((r) => [r.id, r]));
        if (roleMap.size !== 2 || roles.rows.some((r) => r.organization_id !== organizationId || !r.is_active))
            return badRequest("Delegation roles must be active and belong to the organization");
        if (isAdmin(auth.actor) && roles.rows.some((r) => r.is_system))
            return jsonResponse({ status: false, message: "ADMIN cannot create system role delegations" }, 403);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO rbac.role_delegations(organization_id,delegator_role_id,target_role_id,can_create_users,can_assign_role,can_manage_users,is_active,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
                [
                    organizationId,
                    delegatorRoleId,
                    targetRoleId,
                    body.canCreateUsers === true,
                    body.canAssignRole === true,
                    body.canManageUsers === true,
                    body.isActive !== false,
                    auth.actor.id,
                ],
            );
            await client.query("COMMIT");
            await audit(
                auth.actor,
                "DELEGATION_CREATED",
                "rbac.role_delegations",
                result.rows[0].id,
                null,
                result.rows[0],
            );
            return jsonResponse(
                { status: true, message: "Delegation rule created successfully", data: result.rows[0] },
                201,
            );
        } catch (error) {
            await client.query("ROLLBACK");
            const e = error as { code?: string };
            if (e.code === "23505")
                return jsonResponse({ status: false, message: "Delegation rule already exists" }, 409);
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
