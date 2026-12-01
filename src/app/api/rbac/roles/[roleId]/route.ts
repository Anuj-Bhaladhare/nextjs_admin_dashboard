import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";

const pool = getPostgresPool();

interface CurrentUser {
    id: string;
    role: string;
    organization_id: string | null;
    sessionId: string;
    roleId: string;
}

interface UsersRole {
    id: string;
    organization_id: string;
    name: string;
    code: string;
    description: string;
    role_type: string;
    is_system: boolean;
    is_active: boolean;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}


// Get role details
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   get:
 *     tags: [RBAC]
 *     summary: Get role details
 *     operationId: getRbacRole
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
 *         description: Role details retrieved successfully.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async ( 
    request: NextRequest,
   { params }: { params: Promise<{ roleId: string }> }
): Promise<NextResponse> => {
    try {

        // fetch id from the parameter
        const { roleId } = await params;

        if (!roleId) {
            return jsonResponse(
                {
                    status: false,
                    message: "Invalid role ID"
                },
                400
            );
        }

        const user = await getCurrentUser();
        if (!user) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        } 
        
        if (!["ADMIN", "SUPER ADMIN"].includes(user?.role)) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        }

        const db_response = await pool.query(
            `SELECT * FROM rbac.roles WHERE id = $1`,
            [roleId]
        );

        if (db_response.rows.length === 0 || !db_response.rows[0]) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role not found"
                },
                404
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Role details retrieved successfully",
                data: db_response.rows[0]
            }, 
            200
        );

    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            }, 
            500
        );
    }
}



// Update role metadata
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   patch:
 *     tags: [RBAC]
 *     summary: Update role metadata
 *     operationId: updateRbacRole
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *     responses:
 *       '200':
 *         description: Role metadata updated successfully.
 *       '400':
 *         description: Invalid role metadata.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const PATCH = async ( 
    request: NextRequest,
    { params }: { params: { roleId: string }}
) => {
    try {

        // Get Role ID from the parameters
        const { roleId } = await params;

        if (!roleId) {
            return jsonResponse(
                {
                    status: false,
                    message: "Invalid role ID"
                },
                400
            );
        }

        const user: CurrentUser | null = await getCurrentUser();
        if (!user) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        } 
        
        if (!["ADMIN", "SUPER ADMIN"].includes(user?.role)) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        }

        
        // get the request body
        let requestBody: UsersRole;
        try {
            requestBody = await request.json();
        } catch (error) {
            return jsonResponse(
                {
                    status: false,
                    message: "Invalid request body"
                },
                400
            );
        }

        const { name, description } = requestBody;

        if (!name || !description ) {
            return jsonResponse(
                {
                    status: false,
                    message: "Missing required fields"
                },
                400
            );
        }
        
        // Update the role metadata in the database
        const db_response = await pool.query(
            `
                UPDATE rbac.roles 
                SET 
                    name = $1, 
                    description = $2, 
                    updated_by = $3, 
                    updated_at = NOW() 
                WHERE 
                    id = $4 
                RETURNING *
            `,
            [name, description, user.id, roleId]
        );

        if (db_response.rows.length === 0 || !db_response.rows[0]) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role not found"
                },
                404
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Role metadata updated successfully",
                data: db_response.rows[0]
            }, 
            200
        );

    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            },
            500
        );
    }
}



// Delete custom role
/**
 * @swagger
 * /api/rbac/roles/{roleId}:
 *   delete:
 *     tags: [RBAC]
 *     summary: Delete a custom role
 *     operationId: deleteRbacRole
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
 *         description: Custom role deleted successfully.
 *       '404':
 *         description: Role not found.
 *       '500':
 *         description: Internal server error.
 */
export const DELETE = async (
    request: NextRequest,
    { params }: { params: { roleId: string } }
) => {
    try {

        // Get Role ID from the parameters
        const user: CurrentUser | null = await getCurrentUser();
        if (!user) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        } 
        // Check if the user has the required role to delete a custom role
        if (!["ADMIN", "SUPER ADMIN"].includes(user?.role)) {
            return jsonResponse({
                status: false,
                message: "Unauthorized"
            }, 401);
        }

        const { roleId } = await params;
        
        if (!roleId) {
            return jsonResponse(
                {
                    status: false,
                    message: "Invalid role ID"
                },
                400
            );
        }

        // Delete the custom role from the database
        const db_response = await pool.query(
            `
                UPDATE rbac.roles 
                SET
                    deleted_at = NOW(),
                    deleted_by = $1,
                    updated_by = $2,
                    updated_at = NOW()
                WHERE 
                    id = $3
                AND 
                    deleted_at IS NULL
                RETURNING *
            `, [user.id, user.id, roleId]
        );

        if (db_response.rows.length === 0 || !db_response.rows[0]) {
            return jsonResponse(
                {
                    status: false,
                    message: "Role not found"
                },
                404
            );
        }

        return jsonResponse(
            {
                status: true,
                message: "Custom role deleted successfully",
                data: db_response.rows[0]
            }, 
            200
        );


    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            }, 
            500
        );
    }
}
