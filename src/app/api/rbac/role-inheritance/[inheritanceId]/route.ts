import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isUuid, pool, requireActor } from "../../_lib";

// Get relationship details
/**
 * @swagger
 * /api/rbac/role-inheritance/{inheritanceId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get role inheritance relationship details
 *     operationId: getRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: inheritanceId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Role inheritance relationship retrieved successfully.
 *       '404':
 *         description: Relationship not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (_request: NextRequest, { params }: { params: Promise<{ inheritanceId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { inheritanceId } = await params;
        if (!isUuid(inheritanceId)) return badRequest("Invalid inheritance ID");
        const values: unknown[] = [inheritanceId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND pr.organization_id=$2 AND cr.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const result = await pool.query(
            `SELECT i.*,pr.name parent_role_name,cr.name child_role_name FROM rbac.role_inheritance i JOIN rbac.roles pr ON pr.id=i.parent_role_id JOIN rbac.roles cr ON cr.id=i.child_role_id WHERE i.id=$1${scope}`,
            values,
        );
        if (!result.rows[0]) return jsonResponse({ status: false, message: "Inheritance relationship not found" }, 404);
        return jsonResponse({
            status: true,
            message: "Inheritance relationship retrieved successfully",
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

// Remove inheritance
/**
 * @swagger
 * /api/rbac/role-inheritance/{inheritanceId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Remove a role inheritance relationship
 *     operationId: deleteRbacRoleInheritance
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: inheritanceId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Role inheritance relationship removed successfully.
 *       '404':
 *         description: Relationship not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (_request: NextRequest, { params }: { params: Promise<{ inheritanceId: string }> }) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { inheritanceId } = await params;
        if (!isUuid(inheritanceId)) return badRequest("Invalid inheritance ID");
        const values: unknown[] = [inheritanceId];
        let scope = "";
        if (isAdmin(auth.actor)) {
            scope = " AND pr.organization_id=$2 AND cr.organization_id=$2";
            values.push(auth.actor.organization_id);
        }
        const old = await pool.query(
            `SELECT i.* FROM rbac.role_inheritance i JOIN rbac.roles pr ON pr.id=i.parent_role_id JOIN rbac.roles cr ON cr.id=i.child_role_id WHERE i.id=$1${scope}`,
            values,
        );
        if (!old.rows[0]) return jsonResponse({ status: false, message: "Inheritance relationship not found" }, 404);
        await pool.query("DELETE FROM rbac.role_inheritance WHERE id=$1", [inheritanceId]);
        await audit(auth.actor, "ROLE_INHERITANCE_REMOVED", "rbac.role_inheritance", inheritanceId, old.rows[0], null);
        return jsonResponse({
            status: true,
            message: "Inheritance relationship removed successfully",
            data: old.rows[0],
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
