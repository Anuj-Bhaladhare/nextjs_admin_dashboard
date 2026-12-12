import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";


// Initiate global password reset
/**
 * @swagger
 * /api/admin/users/{userId}/password-reset:
 *   post:
 *     tags:
 *       - User Management
 *     summary: Initiate a global user password reset
 *     description: Starts the password reset process for a user. Administrators cannot view or directly set a user's password. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: initiateGlobalUserPasswordReset
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user whose password reset is requested.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Password reset process initiated successfully.
 *       '401':
 *         description: Authentication is required.
 *       '403':
 *         description: The authenticated user does not have permission to manage global users.
 *       '404':
 *         description: User not found.
 *       '500':
 *         description: An unexpected server error occurred.
 *       '501':
 *         description: Not implemented yet (backlog).
 */
export const POST = async () => {
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 13 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.password.reset");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};
