import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { getUserStatistics } from "../company.repository";

// User counts for the company (TASKS P6-03). One company → every user counts, so the numbers come
// from core.users rather than a membership table.
// The old membership_status counts (active/inactive/suspended members) have no equivalent and are gone.

/**
 * @swagger
 * /api/company/statistics:
 *   get:
 *     tags: [Company]
 *     summary: Count the company's users by account status
 *     description: Requires the permission `users.read` (the numbers are user data).
 *     operationId: getCompanyStatistics
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: User counts.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: boolean, example: true }
 *                 message: { type: string, example: Company statistics retrieved successfully }
 *                 data:
 *                   type: object
 *                   properties:
 *                     total_users: { type: integer }
 *                     active_users: { type: integer }
 *                     invited_users: { type: integer }
 *                     suspended_users: { type: integer }
 *                     disabled_users: { type: integer }
 *                     locked_users: { type: integer }
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Missing permission `users.read`.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async () => {
    try {
        const auth = await requirePermission("users.read");
        if ("response" in auth) return auth.response;

        const statistics = await getUserStatistics();
        return jsonResponse(
            { status: true, message: "Company statistics retrieved successfully", data: statistics },
            200,
        );
    } catch (error) {
        console.error("GET /api/company/statistics error:", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
