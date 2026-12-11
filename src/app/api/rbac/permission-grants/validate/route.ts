import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { badRequest, isAdmin, isUuid, pool, readJson, requireActor } from "../../_lib";

// Validate permission grant proposal
/**
 * @swagger
 * /api/rbac/permission-grants/validate:
 *   post:
 *     tags: [RBAC]
 *     summary: Validate a permission grant proposal
 *     operationId: validateRbacPermissionGrant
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
 *         description: Permission grant proposal validation completed.
 *       '400':
 *         description: Permission grant proposal is invalid.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const delegatorRoleId = body.delegatorRoleId,
            targetRoleId = body.targetRoleId,
            permissionIds = body.permissionIds;
        if (
            !isUuid(delegatorRoleId) ||
            !isUuid(targetRoleId) ||
            delegatorRoleId === targetRoleId ||
            !Array.isArray(permissionIds) ||
            permissionIds.length > 500 ||
            !permissionIds.every(isUuid)
        )
            return jsonResponse(
                {
                    status: true,
                    message: "Permission grant validation completed",
                    data: { valid: false, reason: "INVALID_INPUT" },
                },
                200,
            );
        const [roles, perms] = await Promise.all([
            pool.query("SELECT id,organization_id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
                [delegatorRoleId, targetRoleId],
            ]),
            pool.query("SELECT id,is_active FROM rbac.permissions WHERE id=ANY($1::uuid[])", [permissionIds]),
        ]);
        const invalid = [...permissionIds.filter((id) => !perms.rows.some((p) => p.id === id))];
        const inactive = perms.rows.filter((p) => !p.is_active).map((p) => p.id);
        const dr = roles.rows.find((r) => r.id === delegatorRoleId),
            tr = roles.rows.find((r) => r.id === targetRoleId);
        let unauthorized = false;
        if (isAdmin(auth.actor))
            unauthorized =
                dr?.organization_id !== auth.actor.organization_id ||
                tr?.organization_id !== auth.actor.organization_id ||
                dr?.is_system ||
                tr?.is_system ||
                false;
        const valid =
            roles.rows.length === 2 &&
            !roles.rows.some((r) => !r.is_active) &&
            dr?.organization_id === tr?.organization_id &&
            !invalid.length &&
            !inactive.length &&
            !unauthorized;
        return jsonResponse(
            {
                status: true,
                message: "Permission grant validation completed",
                data: {
                    valid,
                    invalidPermissions: invalid,
                    inactivePermissions: inactive,
                    unauthorizedPermissions: unauthorized ? permissionIds : [],
                    reason: valid ? null : "GRANT_POLICY_VIOLATION",
                },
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
