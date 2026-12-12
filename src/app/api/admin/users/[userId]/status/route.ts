import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";


// Change global account status
/**
 * @swagger
 * /api/admin/users/{userId}/status:
 *   patch:
 *     tags:
 *       - User Management
 *     summary: Change global user account status
 *     description: Updates the account status of a user across the system. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: updateGlobalUserStatus
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user whose status is to be changed.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 description: New account status.
 *     responses:
 *       '200':
 *         description: User account status updated successfully.
 *       '400':
 *         description: The requested account status is invalid.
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
export const PATCH = async () => {
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 23 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.status.update");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};
