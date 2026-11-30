import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { getPostgresPool } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";

const pool = getPostgresPool();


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
export const PATCH = async () => {
    try {

        console.log("Update role metadata");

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
export const DELETE = async () => {
    try {

        console.log("Delete custom role");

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
