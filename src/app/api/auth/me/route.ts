import { jsonResponse } from "@/app/api/jsonResponse";
import MeRepository from "./me.repository"
import { getCurrentUser } from "@/lib/auth/session";

const [{ getUserByUserId, getCompany }] = MeRepository();

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     tags:
 *       - Authentication
 *     summary: Get the current user's profile
 *     description: >
 *       Returns the profile for the authenticated user. Requires a valid
 *       access_token cookie belonging to an active, non-revoked session.
 *       Single organization: there is no organization field; `role` is the role CODE
 *       (e.g. SUPER_ADMIN), `role_name` its display name, and `company` comes from
 *       core.company_profile (null when that row does not exist).
 *     operationId: getCurrentUserProfile
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Current user's profile was retrieved successfully.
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
 *                   example: User Profile get Successfylly
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       format: uuid
 *                     first_name:
 *                       type: string
 *                     last_name:
 *                       type: [string, 'null']
 *                     username:
 *                       type: [string, 'null']
 *                     email:
 *                       type: string
 *                       format: email
 *                     mobile:
 *                       type: [string, 'null']
 *                     status:
 *                       type: string
 *                       enum: [INVITED, ACTIVE, SUSPENDED, DISABLED, LOCKED]
 *                     email_verified_at:
 *                       type: [string, 'null']
 *                       format: date-time
 *                     mobile_verified_at:
 *                       type: [string, 'null']
 *                       format: date-time
 *                     failed_login_attempts:
 *                       type: integer
 *                     locked_until:
 *                       type: [string, 'null']
 *                       format: date-time
 *                     last_login_at:
 *                       type: [string, 'null']
 *                       format: date-time
 *                     created_by:
 *                       type: [string, 'null']
 *                       format: uuid
 *                     updated_by:
 *                       type: [string, 'null']
 *                       format: uuid
 *                     created_at:
 *                       type: string
 *                       format: date-time
 *                     updated_at:
 *                       type: string
 *                       format: date-time
 *                     role:
 *                       type: string
 *                       description: Role code, used for authorization.
 *                       example: SUPER_ADMIN
 *                     role_name:
 *                       type: string
 *                       description: Role display name.
 *                       example: SUPER ADMIN
 *                     session_id:
 *                       type: string
 *                       format: uuid
 *                     role_id:
 *                       type: string
 *                       format: uuid
 *                 company:
 *                   type: [object, 'null']
 *                   properties:
 *                     name:
 *                       type: string
 *                       example: Indian Force Security Services
 *                     logoUrl:
 *                       type: [string, 'null']
 *       '401':
 *         description: Access token is missing, invalid, expired, or not associated with an active session.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Unauthorized.
 *       '500':
 *         description: An unexpected server error prevented the profile from being retrieved.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 */
export const GET = async () => {
    try {
        const user = await getCurrentUser();

        if (!user) {
            return jsonResponse({ status: false, message: "Unauthorized." }, 401);
        }

        const [userProfile, company] = await Promise.all([
            getUserByUserId(user.id),
            getCompany(),
        ]);

        if (!userProfile) {
            return jsonResponse({ status: false, message: "Unauthorized." }, 401);
        }

        return jsonResponse(
            {
                status: true,
                message: "User Profile get Successfylly",
                user: {
                    ...userProfile,
                    role: user.role,
                    role_name: user.roleName,
                    session_id: user.sessionId,
                    role_id: user.roleId,
                },
                company,
            },
            200,
        );
    } catch (error) {
        console.error("GET /api/auth/me failed:", error instanceof Error ? error.message : error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
