import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, delegationColumns, isSuperAdmin, isUuid, pool, readJson } from "../../_lib";

// The rule with the system flag of both roles; ADMIN may not change rules that involve a system role
// (ARCHITECTURE.md §9, same rule as POST /api/rbac/delegations).
async function findDelegation(delegationId: string) {
    const result = await pool.query(
        `SELECT ${delegationColumns("d")}, (dr.is_system OR tr.is_system) AS involves_system_role
           FROM rbac.role_delegations d
           JOIN rbac.roles dr ON dr.id = d.delegator_role_id
           JOIN rbac.roles tr ON tr.id = d.target_role_id
          WHERE d.id = $1`,
        [delegationId],
    );
    if (!result.rows[0]) return null;
    const { involves_system_role: involvesSystemRole, ...delegation } = result.rows[0];
    return { delegation, involvesSystemRole: involvesSystemRole === true };
}

const SYSTEM_ROLE_FORBIDDEN = { status: false, message: "ADMIN cannot change system role delegations" };

// Get delegation detail
/**
 * @swagger
 * /api/rbac/delegations/{delegationId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get delegation rule details
 *     operationId: getRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: delegationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Delegation detail retrieved successfully (rule plus delegator_role_name, target_role_name).
 *       '400':
 *         description: Invalid delegation ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '404':
 *         description: Delegation not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.delegations.read");
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const result = await pool.query(
            `SELECT ${delegationColumns("d")}, dr.name delegator_role_name, tr.name target_role_name
               FROM rbac.role_delegations d
               JOIN rbac.roles dr ON dr.id = d.delegator_role_id
               JOIN rbac.roles tr ON tr.id = d.target_role_id
              WHERE d.id = $1`,
            [delegationId],
        );
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Delegation not found" }, 404);
        return jsonResponse({
            status: true,
            message: "Delegation detail retrieved successfully",
            data: result.rows[0],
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

// Update delegation capabilities
/**
 * @swagger
 * /api/rbac/delegations/{delegationId}:
 *   patch:
 *     tags: [RBAC]
 *     summary: Update delegation capabilities
 *     description: ADMIN cannot change rules that involve a system role (ARCHITECTURE.md §9).
 *     operationId: updateRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: delegationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             properties:
 *               canCreateUsers: { type: boolean }
 *               canAssignRole: { type: boolean }
 *               canManageUsers: { type: boolean }
 *               isActive: { type: boolean }
 *     responses:
 *       '200':
 *         description: Delegation updated successfully.
 *       '400':
 *         description: Invalid delegation ID or body, an unknown field, or a non-boolean value.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN on a rule that involves a system role.
 *       '404':
 *         description: Delegation not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async (request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.delegations.update");
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const found = await findDelegation(delegationId);
        if (!found) return jsonResponse({ status: false, message: "Delegation not found" }, 404);
        if (!isSuperAdmin(auth.user) && found.involvesSystemRole) return jsonResponse(SYSTEM_ROLE_FORBIDDEN, 403);
        const old = found.delegation;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        if (
            Object.keys(body).some(
                (k) => !["canCreateUsers", "canAssignRole", "canManageUsers", "isActive"].includes(k),
            )
        )
            return badRequest("Unknown delegation update field");
        for (const k of ["canCreateUsers", "canAssignRole", "canManageUsers", "isActive"])
            if (k in body && typeof body[k] !== "boolean") return badRequest(`${k} must be a boolean`);
        const canCreateUsers = "canCreateUsers" in body ? body.canCreateUsers : old.can_create_users;
        const canAssignRole = "canAssignRole" in body ? body.canAssignRole : old.can_assign_role;
        const canManageUsers = "canManageUsers" in body ? body.canManageUsers : old.can_manage_users;
        const isActive = "isActive" in body ? body.isActive : old.is_active;
        const result = await pool.query(
            `UPDATE rbac.role_delegations
                SET can_create_users=$1,can_assign_role=$2,can_manage_users=$3,is_active=$4
              WHERE id=$5
              RETURNING ${delegationColumns()}`,
            [canCreateUsers, canAssignRole, canManageUsers, isActive, delegationId],
        );
        await audit(auth.user, "DELEGATION_UPDATED", "rbac.role_delegations", delegationId, old, result.rows[0]);
        return jsonResponse({ status: true, message: "Delegation updated successfully", data: result.rows[0] });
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

// Remove delegation rule
/**
 * @swagger
 * /api/rbac/delegations/{delegationId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Remove a delegation rule
 *     description: >
 *       Deactivates the rule (sets is_active = false); the row stays, so the same delegator/target pair cannot be
 *       created again (409) — re-activate it with PATCH instead. ADMIN cannot remove rules that involve a system role.
 *     operationId: deleteRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: delegationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: Delegation rule removed (deactivated) successfully.
 *       '400':
 *         description: Invalid delegation ID.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or ADMIN on a rule that involves a system role.
 *       '404':
 *         description: Delegation not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.delegations.delete");
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const found = await findDelegation(delegationId);
        if (!found) return jsonResponse({ status: false, message: "Delegation not found" }, 404);
        if (!isSuperAdmin(auth.user) && found.involvesSystemRole) return jsonResponse(SYSTEM_ROLE_FORBIDDEN, 403);
        const result = await pool.query(
            `UPDATE rbac.role_delegations SET is_active=FALSE WHERE id=$1 RETURNING ${delegationColumns()}`,
            [delegationId],
        );
        await audit(
            auth.user,
            "DELEGATION_REMOVED",
            "rbac.role_delegations",
            delegationId,
            found.delegation,
            result.rows[0],
        );
        return jsonResponse({ status: true, message: "Delegation rule removed successfully", data: result.rows[0] });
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
