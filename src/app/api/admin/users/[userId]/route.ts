import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";


// Get any user globally
/**
 * @swagger
 * /api/admin/users/{userId}:
 *   get:
 *     tags:
 *       - User Management
 *     summary: Get a global user
 *     description: Retrieves a user account by ID across the system. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: getGlobalUser
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user to retrieve.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: User retrieved successfully.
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
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 4 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.read");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};

// 	Update any user's basic information
/**
 * @swagger
 * /api/admin/users/{userId}:
 *   patch:
 *     tags:
 *       - User Management
 *     summary: Update a global user's basic information
 *     description: Updates basic information for a user account across the system. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: updateGlobalUser
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user to update.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *             description: User fields to update.
 *     responses:
 *       '200':
 *         description: User updated successfully.
 *       '400':
 *         description: The request body is invalid.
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
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 5 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.update");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};

// 	Delete/soft-delete a global user
/**
 * @swagger
 * /api/admin/users/{userId}:
 *   delete:
 *     tags:
 *       - User Management
 *     summary: Delete or deactivate a global user
 *     description: Deletes or soft-deletes a user account according to the applicable policy. Reserved for ADMIN and SUPER_ADMIN users.
 *     operationId: deleteGlobalUser
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: ID of the user to delete or deactivate.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: User deleted or deactivated successfully.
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
export const DELETE = async () => {
    // Auth first (CLAUDE.md §5, P10-02). Not implemented yet: backlog row 3 in
    // docs/API-Architecture/user_management.md.
    const auth = await requirePermission("users.delete");
    if ("response" in auth) return auth.response;

    return jsonResponse({ status: false, message: "Not implemented." }, 501);
};
