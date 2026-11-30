import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";

// PostgreSQL database connection
const pool = getPostgresPool();

// Roles data types
interface Role {
    "organization_id": string;
    "name": string;
    "code": string;
    "description": string;
    "role_type": string;
    "is_system": boolean;
    "is_active": boolean;
    "created_by": null | string;
    "updated_by": null | string;
}

// List roles
/**
 * @swagger
 * /api/rbac/roles:
 *   get:
 *     tags: [RBAC]
 *     summary: List roles
 *     operationId: listRbacRoles
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Roles retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (): Promise<NextResponse> => {
    try {

        // check user is authenticated
        // check user is authenticated
        const user = await getCurrentUser();
        if (!user) {
            return jsonResponse( { status: false, message: "Unauthorized" }, 401 );
        }

        if (!["ADMIN", "SUPER ADMIN"].includes(user.role)) {
            return jsonResponse( { status: false, message: "Forbidden" }, 403 );
        }

        const response = await pool.query("SELECT * FROM rbac.roles");

        if (response.rows.length === 0 || !response.rows) {
            return jsonResponse(
                {
                    status: false,
                    message: "No roles found"
                },
                404
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Roles retrieved successfully",
                data: response.rows,
        
            },
            200
        );

    } catch (error) {
        console.error("Internal Server Error || GET -> /api/rbac/roles", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            }, 
            500
        );
    }
}


// Create a role
/**
 * @swagger
 * /api/rbac/roles:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a role
 *     operationId: createRbacRole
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
 *       '201':
 *         description: Role created successfully.
 *       '400':
 *         description: Invalid role data.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
    try {
        // Check user authentication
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
        console.log("user-------user: ", user);

        // Check user authorization
        if (!["ADMIN", "SUPER ADMIN"].includes(user.role)) {
            return jsonResponse(
                {
                    status: false,
                    message: "Forbidden"
                },
                403
            );
        }

        // Parse request body
        let body: Partial<Role>;
        try {
            body = await request.json();
        } catch {
            return jsonResponse(
                {
                    status: false,
                    message: "Invalid JSON request body"
                },
                400
            );
        }

        const { name, code, description, is_active } = body;

        // Validate request body
        if (!name || typeof name !== "string") {
            return jsonResponse(
                {
                    status: false,
                    message: "Role name is required"
                },
                400
            );
        }

        const trimmedName = name.trim();
        if (trimmedName.length === 0) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role name is required"
                },
                400
            );
        }

        if (trimmedName.length > 150) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role name must be at most 150 characters"
                },
                400
            );
        }

        if (description !== undefined && typeof description !== "string") {
            return jsonResponse(
                {
                    status: false,
                    message: "Description must be a string"
                },
                400
            );
        }

        if (is_active !== undefined && typeof is_active !== "boolean") {
            return jsonResponse(
                {
                    status: false,
                    message: "is_active must be a boolean"
                },
                400
            );
        }

        if (code !== undefined && typeof code !== "string") {
            return jsonResponse(
                {
                    status: false,
                    message: "Role code must be a string"
                },
                400
            );
        }

        const roleCode = (
            code && typeof code === "string"
                ? code
                : trimmedName
        )
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "");

        if (!roleCode || roleCode.length > 100) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role code must contain 1 to 100 letters, numbers, or underscores"
                },
                400
            );
        }

        if (["SUPER_ADMIN", "ADMIN"].includes(roleCode)) {
            return jsonResponse(
                {
                    status: false,
                    message: "Protected system role codes cannot be created through this endpoint"
                },
                403
            );
        }

        // Create role
        let createRole;
        try {
            createRole = await pool.query(
                `INSERT INTO rbac.roles (
                    organization_id,
                    name,
                    code,
                    description,
                    role_type,
                    is_system,
                    is_active,
                    created_by,
                    updated_by
                 )
                 VALUES ($1, $2, $3, $4, 'CUSTOM', FALSE, $5, $6, $6)
                 RETURNING *`,
                [
                    user.organization_id,
                    trimmedName,
                    roleCode,
                    description?.trim() || null,
                    is_active ?? true,
                    user.id,
                ]
            );
        } catch (error) {
            const dbError = error as { code?: string };

            if (dbError.code === "23505") {
                return jsonResponse(
                    {
                        status: false,
                        message: "A role with this code already exists in the organization",
                    },
                    409
                );
            }

            if (dbError.code === "23503") {
                return jsonResponse(
                    {
                        status: false,
                        message: "The organization or current user is invalid",
                    },
                    400
                );
            }

            if (dbError.code === "22P02") {
                return jsonResponse(
                    {
                        status: false,
                        message: "Invalid organization ID",
                    },
                    400
                );
            }

            throw error;
        }

        return jsonResponse(
            {
                status: true,
                message: "Role created successfully",
                data: createRole.rows[0]
            },
            201
        );

    } catch (error) {
        console.error("Internal Server Error:", error);

        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            },
            500
        );
    }
};
