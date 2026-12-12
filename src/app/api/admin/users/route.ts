import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { getAllUsersList } from "./users.repository";


// List all system users
/**
 * @swagger
 * /api/admin/users:
 *   get:
 *     tags:
 *       - User Management
 *     summary: List users
 *     description: Lists the company's user accounts. Requires the permission `users.read`.
 *     operationId: listGlobalUsers
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number for pagination.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Maximum number of users to return.
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for matching users.
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: Filter users by account status.
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *         description: User field to sort by.
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort direction.
 *     responses:
 *       '200':
 *         description: System users retrieved successfully.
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
 *                   type: array
 *                   items:
 *                     type: object
 *                     additionalProperties: true
 *       '401':
 *         description: Authentication is required.
 *       '403':
 *         description: Missing permission `users.read`.
 *       '500':
 *         description: An unexpected server error occurred.
 */
export const GET = async (
    request: NextRequest
): Promise<NextResponse> => {
    try {

        // 1-2. Authentication + authorization: permission code, never the role name (P6-04).
        const auth = await requirePermission("users.read");
        if ("response" in auth) return auth.response;

        // 3. Read query parameters
        const searchParams = request.nextUrl.searchParams;

        const page = Math.max(
            1,
            Number(searchParams.get("page")) || 1
        );

        const limit = Math.min(
            100,
            Math.max(
                1,
                Number(searchParams.get("limit")) || 10
            )
        );

        const search = searchParams.get("search") || undefined;
        const status = searchParams.get("status") || undefined;

        const sortBy = searchParams.get("sortBy") || "created_at";

        const sortOrder =
            searchParams.get("sortOrder") === "asc"
                ? "asc"
                : "desc";

        // 4. Fetch users
        const result = await getAllUsersList({
            page,
            limit,
            search,
            status,
            sortBy,
            sortOrder
        });

        // 5. Return response
        return jsonResponse(
            {
                status: true,
                message: result.message,
                data: result.users
            },
            200
        );

    } catch (error) {
        console.error("Get all users failed:", error);

        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error"
            },
            500
        );
    }
};



// 	Create a global user
/**
 * @swagger
 * /api/admin/users:
 *   post:
 *     tags:
 *       - User Management
 *     summary: Create a user (not implemented yet)
 *     description: |
 *       Requires the permission `users.create`. **Stub:** validates that the body is an object and returns 201
 *       without creating anything — user creation is still to be built (see docs/API-Architecture/user_management.md).
 *     operationId: createGlobalUser
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *             description: User account fields to create.
 *     responses:
 *       '201':
 *         description: Global user created successfully.
 *       '400':
 *         description: The request body is invalid.
 *       '401':
 *         description: Authentication is required.
 *       '403':
 *         description: Missing permission `users.create`.
 *       '500':
 *         description: An unexpected server error occurred.
 */
export const POST = async( 
    request: NextRequest 
): Promise<NextResponse> => {
    try {
        
        // 1-2. Authentication + authorization: permission code, never the role name (P6-04).
        const auth = await requirePermission("users.create");
        if ("response" in auth) return auth.response;

        // 3. Read request body
        const requestBody = await request.json();

        // 4. Validate request body
        if (!requestBody || typeof requestBody !== "object") {
            return jsonResponse(
                { status: false, message: "Invalid request body." },
                400
            );
        }

        // 5. Create user logic here (not implemented in this snippet)
        // For example, you might call a function like createUser(requestBody)

        // 6. Return success response
        return jsonResponse(
            {
                status: true,
                message: "Global user created successfully."
            },
            201
        );

    } catch (error) {
        console.error("Login failed:", error);
        return jsonResponse(
            {  
                status: false, 
                message: "Internal Server Error",
            },
            500
        );
    }
} 
