import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../_lib";

// Validate inheritance proposal
/**
 * @swagger
 * /api/rbac/role-inheritance/validate:
 *   post:
 *     tags: [RBAC]
 *     summary: Validate a role inheritance proposal
 *     description: >
 *       Dry run of POST /api/rbac/role-inheritance; never writes. Always 200 with `data.valid` and `data.reason`
 *       (INVALID_OR_SELF_INHERITANCE, INACTIVE_OR_INVALID_ROLE, UNAUTHORIZED_SCOPE_OR_SYSTEM_ROLE for ADMIN with a
 *       system role, CIRCULAR_INHERITANCE, or null).
 *     operationId: validateRbacRoleInheritance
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
 *               childRoleId: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Validation result { valid, reason }.
 *       '400':
 *         description: Invalid JSON request body.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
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
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "INVALID_OR_SELF_INHERITANCE" },
                },
                200,
            );
        const roles = await pool.query("SELECT id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
            [parentRoleId, childRoleId],
        ]);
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
        // Reason code kept for response compatibility; with one company only the system-role part applies.
        if (!isSuperAdmin(auth.user) && (parent.is_system || child.is_system))
            return jsonResponse(
                {
                    status: true,
                    message: "Inheritance validation completed",
                    data: { valid: false, reason: "UNAUTHORIZED_SCOPE_OR_SYSTEM_ROLE" },
                },
                200,
            );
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
