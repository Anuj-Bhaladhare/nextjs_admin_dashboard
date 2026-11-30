
import { NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";

const pool = getPostgresPool();

/**
 * @swagger
 * /api/rbac/roles/permission-matrix:
 *   get:
 *     tags: [RBAC]
 *     summary: View role-permission matrix
 *     operationId: getRbacRolePermissionMatrix
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Permission matrix retrieved successfully.
 *       '401':
 *         description: Unauthorized.
 *       '403':
 *         description: Forbidden.
 *       '500':
 *         description: Internal server error.
 */

export const GET = async (): Promise<NextResponse> => {
    try {
        // 1. Authentication
        const user = await getCurrentUser();

        if (!user) {
            return jsonResponse(
                {
                    status: false,
                    message: "Unauthorized"
                },
                401
            );
        }

        // 2. Role authorization
        if (!["ADMIN", "SUPER ADMIN"].includes(user.role)) {
            return jsonResponse(
                {
                    status: false,
                    message: "Forbidden"
                },
                403
            );
        }

        // 3. Determine organization scope
        const isSuperAdmin = user.role === "SUPER ADMIN";

        // IMPORTANT:
        // Replace user.organization_id with the actual property
        // returned by your getCurrentUser() function.
        const organizationId = user.organization_id;

        if (!isSuperAdmin && !organizationId) {
            return jsonResponse(
                {
                    status: false,
                    message: "Organization access not found"
                },
                403
            );
        }

        // 4. Fetch permission matrix
        const result = await pool.query(
            `
            SELECT
                r.id AS role_id,
                r.name AS role_name,
                r.code AS role_code,
                r.organization_id,

                m.id AS module_id,
                m.name AS module_name,
                m.code AS module_code,
                m.sort_order,

                p.id AS permission_id,
                p.name AS permission_name,
                p.code AS permission_code,
                p.description AS permission_description,

                CASE
                    WHEN rp.id IS NOT NULL THEN TRUE
                    ELSE FALSE
                END AS is_granted

            FROM rbac.roles r

            CROSS JOIN rbac.permissions p

            INNER JOIN rbac.modules m
                ON m.id = p.module_id

            LEFT JOIN rbac.role_permissions rp
                ON rp.role_id = r.id
                AND rp.permission_id = p.id

            WHERE
                r.is_active = TRUE
                AND p.is_active = TRUE
                AND m.is_active = TRUE

                AND (
                    (
                        $1::BOOLEAN = TRUE
                        AND r.organization_id IS NULL
                    )
                    OR
                    (
                        $1::BOOLEAN = FALSE
                        AND r.organization_id = $2::UUID
                    )
                )

            ORDER BY
                r.name,
                m.sort_order,
                m.name,
                p.name;
            `,
            [isSuperAdmin, organizationId || null]
        );

        // 5. Success response
        return jsonResponse(
            {
                status: true,
                message: "Permission matrix retrieved successfully",
                data: {
                    permissionMatrix: result.rows
                },
                meta: {
                    total: result.rows.length
                }
            },
            200
        );

    } catch (error) {
        console.error("Get Permission Matrix Error:", error);

        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            },
            500
        );
    }
};
