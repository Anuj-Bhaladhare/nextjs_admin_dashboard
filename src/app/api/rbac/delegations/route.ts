import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, delegationColumns, isSuperAdmin, isUuid, pagination, pool, readJson } from "../_lib";

// List delegation rules
/**
 * @swagger
 * /api/rbac/delegations:
 *   get:
 *     tags: [RBAC]
 *     summary: List delegation rules
 *     description: Every delegation rule of the company; SUPER_ADMIN and ADMIN see all (ARCHITECTURE.md §9).
 *     operationId: listRbacDelegations
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: delegatorRoleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: targetRoleId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: isActive
 *         schema: { type: string, enum: ["true", "false"] }
 *     responses:
 *       '200':
 *         description: Delegation rules retrieved successfully (`data`, `pagination` = { page, limit, total }).
 *       '400':
 *         description: Invalid delegatorRoleId or targetRoleId.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.delegations.read");
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const conditions: string[] = [];
        const values: unknown[] = [];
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
                `SELECT ${delegationColumns("d")}, dr.name delegator_role_name, tr.name target_role_name
                   FROM rbac.role_delegations d
                   JOIN rbac.roles dr ON dr.id = d.delegator_role_id
                   JOIN rbac.roles tr ON tr.id = d.target_role_id
                   ${where}
                  ORDER BY d.created_at DESC
                  LIMIT $${values.length - 1} OFFSET $${values.length}`,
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
 *     description: >
 *       One rule per (delegatorRoleId, targetRoleId) pair. Both roles must exist and be active. ADMIN cannot
 *       create rules that involve a system role (ARCHITECTURE.md §9).
 *     operationId: createRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [delegatorRoleId, targetRoleId]
 *             properties:
 *               delegatorRoleId: { type: string, format: uuid }
 *               targetRoleId: { type: string, format: uuid, description: Must differ from delegatorRoleId. }
 *               canCreateUsers: { type: boolean, default: false }
 *               canAssignRole: { type: boolean, default: false }
 *               canManageUsers: { type: boolean, default: false }
 *               isActive: { type: boolean, default: true }
 *     responses:
 *       '201':
 *         description: Delegation rule created successfully.
 *       '400':
 *         description: Invalid JSON, invalid or identical role IDs, or a role that is missing or inactive.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN with a system role.
 *       '409':
 *         description: A rule for this delegator/target pair already exists.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("rbac.delegations.create");
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const delegatorRoleId = body.delegatorRoleId;
        const targetRoleId = body.targetRoleId;
        if (!isUuid(delegatorRoleId) || !isUuid(targetRoleId) || delegatorRoleId === targetRoleId)
            return badRequest("Invalid delegation role IDs");
        const roles = await pool.query("SELECT id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
            [delegatorRoleId, targetRoleId],
        ]);
        if (roles.rows.length !== 2 || roles.rows.some((r) => !r.is_active))
            return badRequest("Delegation roles must exist and be active");
        if (!isSuperAdmin(auth.user) && roles.rows.some((r) => r.is_system))
            return jsonResponse({ status: false, message: "ADMIN cannot create system role delegations" }, 403);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO rbac.role_delegations
                    (delegator_role_id,target_role_id,can_create_users,can_assign_role,can_manage_users,is_active,created_by)
                 VALUES($1,$2,$3,$4,$5,$6,$7)
                 RETURNING ${delegationColumns()}`,
                [
                    delegatorRoleId,
                    targetRoleId,
                    body.canCreateUsers === true,
                    body.canAssignRole === true,
                    body.canManageUsers === true,
                    body.isActive !== false,
                    auth.user.id,
                ],
            );
            await client.query("COMMIT");
            await audit(
                auth.user,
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
            // uq_role_delegations_single_org (delegator_role_id, target_role_id), migration 0003.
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
