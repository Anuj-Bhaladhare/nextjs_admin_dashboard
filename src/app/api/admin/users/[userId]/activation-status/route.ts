import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";


// Check global activation status
/**
 * @swagger
 * /api/admin/users/{userId}/activation-status:
 *   get:
 *     tags:
 *       - User Management
 *     summary: Check global user activation status
 *     description: Retrieves the account activation status for a user across the system. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: getGlobalUserActivationStatus
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user to check.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Activation status retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   additionalProperties: true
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
export const GET = async () => {
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 7 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.read");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};
