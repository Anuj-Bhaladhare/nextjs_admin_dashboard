import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isUuid, pool, readJson, requireActor } from "../../_lib";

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
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Delegation rule retrieved successfully.
 *       '404':
 *         description: Delegation rule not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const values: unknown[] = [delegationId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND d.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const result = await pool.query(
            `SELECT d.*,dr.name delegator_role_name,tr.name target_role_name FROM rbac.role_delegations d JOIN rbac.roles dr ON dr.id=d.delegator_role_id JOIN rbac.roles tr ON tr.id=d.target_role_id WHERE d.id=$1${scope}`,
            values,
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
 *     operationId: updateRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: delegationId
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
 *         description: Delegation capabilities updated successfully.
 *       '400':
 *         description: Invalid delegation capabilities.
 *       '404':
 *         description: Delegation rule not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async (request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const values: unknown[] = [delegationId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const old = await pool.query(`SELECT * FROM rbac.role_delegations WHERE id=$1${scope}`, values);
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Delegation not found" }, 404);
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
        const canCreateUsers = "canCreateUsers" in body ? body.canCreateUsers : old.rows[0].can_create_users;
        const canAssignRole = "canAssignRole" in body ? body.canAssignRole : old.rows[0].can_assign_role;
        const canManageUsers = "canManageUsers" in body ? body.canManageUsers : old.rows[0].can_manage_users;
        const isActive = "isActive" in body ? body.isActive : old.rows[0].is_active;
        const result = await pool.query(
            "UPDATE rbac.role_delegations SET can_create_users=$1,can_assign_role=$2,can_manage_users=$3,is_active=$4 WHERE id=$5 RETURNING *",
            [canCreateUsers, canAssignRole, canManageUsers, isActive, delegationId],
        );
        await audit(
            auth.actor,
            "DELEGATION_UPDATED",
            "rbac.role_delegations",
            delegationId,
            old.rows[0],
            result.rows[0],
        );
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
 *     operationId: deleteRbacDelegation
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: delegationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Delegation rule removed successfully.
 *       '404':
 *         description: Delegation rule not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ delegationId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { delegationId } = await params;
        if (!isUuid(delegationId)) return badRequest("Invalid delegation ID");
        const values: unknown[] = [delegationId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const old = await pool.query(`SELECT * FROM rbac.role_delegations WHERE id=$1${scope}`, values);
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Delegation not found" }, 404);
        const result = await pool.query("UPDATE rbac.role_delegations SET is_active=FALSE WHERE id=$1 RETURNING *", [
            delegationId,
        ]);
        await audit(
            auth.actor,
            "DELEGATION_REMOVED",
            "rbac.role_delegations",
            delegationId,
            old.rows[0],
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
