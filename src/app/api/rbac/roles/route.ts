import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, pagination, pool, readJson, ROLE_COLUMNS } from "../_lib";

// List roles
/**
 * @swagger
 * /api/rbac/roles:
 *   get:
 *     tags: [RBAC]
 *     summary: List roles
 *     description: >
 *       Every role of the company. SUPER_ADMIN and ADMIN both see all roles, system roles included
 *       (ARCHITECTURE.md §9); ADMIN can change only non-system roles.
 *     operationId: listRbacRoles
 *     security:
 *       - CookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: search
 *         description: Case-insensitive match on role name or code.
 *         schema: { type: string }
 *       - in: query
 *         name: roleType
 *         schema: { type: string, enum: [SYSTEM, CUSTOM] }
 *       - in: query
 *         name: isActive
 *         schema: { type: string, enum: ["true", "false"] }
 *     responses:
 *       '200':
 *         description: Roles retrieved successfully (`data` = roles, `pagination` = { page, limit, total }).
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.roles.read");
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const search = request.nextUrl.searchParams.get("search")?.trim();
        const roleType = request.nextUrl.searchParams.get("roleType");
        const active = request.nextUrl.searchParams.get("isActive");
        const conditions: string[] = [];
        const values: unknown[] = [];
        if (search) {
            values.push(`%${search}%`);
            conditions.push(`(name ILIKE $${values.length} OR code ILIKE $${values.length})`);
        }
        if (roleType === "SYSTEM" || roleType === "CUSTOM") {
            values.push(roleType);
            conditions.push(`role_type=$${values.length}`);
        }
        if (active === "true" || active === "false") {
            values.push(active === "true");
            conditions.push(`is_active=$${values.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        values.push(limit, offset);
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT ${ROLE_COLUMNS}
                   FROM rbac.roles
                   ${where}
                  ORDER BY name ASC
                  LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(`SELECT COUNT(*)::int AS count FROM rbac.roles ${where}`, values.slice(0, -2)),
        ]);
        return jsonResponse({
            status: true,
            message: "Roles retrieved successfully",
            data: rows.rows,
            pagination: { page, limit, total: count.rows[0].count },
        });
    } catch (error) {
        console.error("Internal Server Error || GET -> /api/rbac/roles", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500,
        );
    }
};

// Create a role
/**
 * @swagger
 * /api/rbac/roles:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a custom role
 *     description: >
 *       Creates a CUSTOM (non-system) role. SUPER_ADMIN and ADMIN may both create custom roles; the codes
 *       SUPER_ADMIN and ADMIN are reserved. Role codes are unique across the company.
 *     operationId: createRbacRole
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string, maxLength: 150 }
 *               code:
 *                 type: string
 *                 maxLength: 100
 *                 description: Normalised to UPPER_SNAKE_CASE; derived from the name when omitted.
 *               description: { type: string }
 *               isActive: { type: boolean, default: true }
 *     responses:
 *       '201':
 *         description: Role created successfully.
 *       '400':
 *         description: Invalid role data.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Not SUPER_ADMIN or ADMIN, or a reserved system role code.
 *       '409':
 *         description: A role with this code already exists.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.roles.create");
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name || name.length > 150) return badRequest("Role name is required");
        const code =
            typeof body.code === "string"
                ? body.code
                      .trim()
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, "_")
                      .replace(/^_+|_+$/g, "")
                : name
                      .trim()
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, "_")
                      .replace(/^_+|_+$/g, "");
        if (!code || code.length > 100) return badRequest("Invalid role code");
        if (["SUPER_ADMIN", "ADMIN"].includes(code))
            return jsonResponse({ status: false, message: "Protected system role codes cannot be created" }, 403);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO rbac.roles(name,code,description,role_type,is_system,is_active,created_by,updated_by)
                 VALUES($1,$2,$3,'CUSTOM',FALSE,$4,$5,$5)
                 RETURNING ${ROLE_COLUMNS}`,
                [
                    name,
                    code,
                    typeof body.description === "string" ? body.description.trim() : null,
                    typeof body.isActive === "boolean" ? body.isActive : true,
                    auth.user.id,
                ],
            );
            await client.query("COMMIT");
            await audit(auth.user, "ROLE_CREATED", "rbac.roles", result.rows[0].id, null, result.rows[0]);
            return jsonResponse({ status: true, message: "Role created successfully", data: result.rows[0] }, 201);
        } catch (error) {
            await client.query("ROLLBACK");
            const dbError = error as { code?: string };
            if (dbError.code === "23505")
                return jsonResponse({ status: false, message: "A role with this code already exists" }, 409);
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error("Internal Server Error:", error);

        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500,
        );
    }
};
