import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { badRequest, isAdmin, isUuid, pool, requireActor, roleVisibleTo } from "../../../_lib";

// View delegation rules for role
/**
 * @swagger
 * /api/rbac/roles/{roleId}/delegations:
 *   get:
 *     tags: [RBAC]
 *     summary: View delegation rules for a role
 *     operationId: listRbacRoleDelegations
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
 *         description: Delegation rules for the role retrieved successfully.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const role = await roleVisibleTo(auth.actor, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const values: unknown[] = [roleId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND d.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const result = await pool.query(
            `SELECT d.*,dr.name AS delegator_role_name,tr.name AS target_role_name FROM rbac.role_delegations d JOIN rbac.roles dr ON dr.id=d.delegator_role_id JOIN rbac.roles tr ON tr.id=d.target_role_id WHERE (d.delegator_role_id=$1 OR d.target_role_id=$1)${scope}`,
            values,
        );
        return jsonResponse({ status: true, message: "Delegation rules retrieved successfully", data: result.rows });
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
