import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isSuperAdmin, isUuid, pool, readJson } from "../../_lib";

// Validate permission grant proposal
/**
 * @swagger
 * /api/rbac/permission-grants/validate:
 *   post:
 *     tags: [RBAC]
 *     summary: Validate a permission grant proposal
 *     description: >
 *       Dry run of POST /api/rbac/permission-grants for several permissions; never writes. Always 200 with
 *       `data.valid`; `reason` is INVALID_INPUT or GRANT_POLICY_VIOLATION when invalid.
 *     operationId: validateRbacPermissionGrant
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [delegatorRoleId, targetRoleId, permissionIds]
 *             properties:
 *               delegatorRoleId: { type: string, format: uuid }
 *               targetRoleId: { type: string, format: uuid }
 *               permissionIds:
 *                 type: array
 *                 maxItems: 500
 *                 items: { type: string, format: uuid }
 *     responses:
 *       '200':
 *         description: >
 *           Validation result: { valid, invalidPermissions, inactivePermissions, unauthorizedPermissions, reason }.
 *           ADMIN gets every permission back as unauthorized when a role is a system role.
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
        const auth = await requirePermission("rbac.permission_grants.create");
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
            pool.query("SELECT id,is_active,is_system FROM rbac.roles WHERE id=ANY($1::uuid[])", [
                [delegatorRoleId, targetRoleId],
            ]),
            pool.query("SELECT id,is_active FROM rbac.permissions WHERE id=ANY($1::uuid[])", [permissionIds]),
        ]);
        const invalid = [...permissionIds.filter((id) => !perms.rows.some((p) => p.id === id))];
        const inactive = perms.rows.filter((p) => !p.is_active).map((p) => p.id);
        const dr = roles.rows.find((r) => r.id === delegatorRoleId),
            tr = roles.rows.find((r) => r.id === targetRoleId);
        // ADMIN cannot grant authority that involves a system role (same rule as POST /api/rbac/permission-grants).
        const unauthorized = !isSuperAdmin(auth.user) && (dr?.is_system === true || tr?.is_system === true);
        const valid =
            roles.rows.length === 2 &&
            !roles.rows.some((r) => !r.is_active) &&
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
