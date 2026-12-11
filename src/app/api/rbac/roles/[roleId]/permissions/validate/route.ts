import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { badRequest, isUuid, readJson, roleVisibleTo, validatePermissionAssignment } from "../../../../_lib";

// Validate proposed permissions before saving
/**
 * @swagger
 * /api/rbac/roles/{roleId}/permissions/validate:
 *   delete:
 *     tags: [RBAC]
 *     summary: Validate proposed permissions before saving
 *     description: The current route handler is DELETE; the supplied endpoint list specifies POST.
 *     operationId: validateRbacRolePermissions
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
 *         description: Permission proposal validation completed.
 *       '400':
 *         description: Permission proposal is invalid.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest, { params }: { params: Promise<{ roleId: string }> }) => {
    try {
        const auth = await requirePermission("rbac.role_permissions.update");
        if ("response" in auth) return auth.response;
        const { roleId } = await params;
        if (!isUuid(roleId)) return badRequest("Invalid role ID");
        const body = await readJson(request);
        if (!body || !Array.isArray(body.permissionIds) || body.permissionIds.length > 500)
            return badRequest("permissionIds must be an array of at most 500 IDs");
        const ids = body.permissionIds as unknown[];
        if (!ids.every((id) => typeof id === "string")) return badRequest("Invalid permissionIds");
        const role = await roleVisibleTo(auth.user, roleId);
        if (!role) return jsonResponse({ status: false, message: "Role not found" }, 404);
        const validation = await validatePermissionAssignment(auth.user, roleId, ids as string[]);
        return jsonResponse(
            {
                status: true,
                message: "Permission assignment validation completed",
                data: { valid: validation.valid, ...validation },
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
