import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { badRequest, isAdmin, isUuid, pool, readJson, requireActor } from "../../_lib";

// Validate inheritance proposal
/**
 * @swagger
 * /api/rbac/role-inheritance/validate:
 *   post:
 *     tags: [RBAC]
 *     summary: Validate a role inheritance proposal
 *     operationId: validateRbacRoleInheritance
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
 *       '200':
 *         description: Role inheritance proposal validation completed.
 *       '400':
 *         description: Inheritance proposal is invalid.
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
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "INVALID_OR_SELF_INHERITANCE" },
                },
                200,
            );
        const roles = await pool.query(
            "SELECT id,organization_id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])",
            [[parentRoleId, childRoleId]],
        );
        const parent = roles.rows.find((r) => r.id === parentRoleId),
            child = roles.rows.find((r) => r.id === childRoleId);
        if (!parent || !child || !parent.is_active || !child.is_active)
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "INACTIVE_OR_INVALID_ROLE" },
                },
                200,
            );
        if (parent.organization_id !== child.organization_id)
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "CROSS_ORGANIZATION_INHERITANCE" },
                },
                200,
            );
        if (
            isAdmin(auth.actor) &&
            (parent.organization_id !== auth.actor.organization_id || parent.is_system || child.is_system)
        )
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "UNAUTHORIZED_SCOPE_OR_SYSTEM_ROLE" },
                },
                200,
            );
        const cycle = await pool.query(
            `WITH RECURSIVE path AS (SELECT $1::uuid AS role_id UNION ALL SELECT i.parent_role_id FROM rbac.role_inheritance i JOIN path p ON i.child_role_id=p.role_id) SELECT 1 FROM path WHERE role_id=$2 LIMIT 1`,
            [childRoleId, parentRoleId],
        );
        return jsonResponse(
            {
                status: true,
                message: "Inheritance validation completed",
                data: { valid: !cycle.rows[0], reason: cycle.rows[0] ? "CIRCULAR_INHERITANCE" : null },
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
