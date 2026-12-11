import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, isUuid, pagination, pool, readJson } from "../_lib";

// List permissions
/**
 * @swagger
 * /api/rbac/permissions:
 *   get:
 *     tags: [RBAC]
 *     summary: List permissions
 *     operationId: listRbacPermissions
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Permissions retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.permissions.read");
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const moduleId = request.nextUrl.searchParams.get("moduleId");
        const search = request.nextUrl.searchParams.get("search")?.trim();
        const active = request.nextUrl.searchParams.get("isActive");
        const conditions: string[] = [];
        const values: unknown[] = [];
        if (moduleId) {
            if (!isUuid(moduleId)) return badRequest("Invalid moduleId");
            values.push(moduleId);
            conditions.push(`p.module_id=$${values.length}`);
        }
        if (search) {
            values.push(`%${search}%`);
            conditions.push(`(p.name ILIKE $${values.length} OR p.code ILIKE $${values.length})`);
        }
        if (active === "true" || active === "false") {
            values.push(active === "true");
            conditions.push(`p.is_active=$${values.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        values.push(limit, offset);
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT p.*, m.name AS module_name, m.code AS module_code FROM rbac.permissions p JOIN rbac.modules m ON m.id=p.module_id ${where} ORDER BY p.name ASC LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(`SELECT COUNT(*)::int AS count FROM rbac.permissions p ${where}`, values.slice(0, -2)),
        ]);
        return jsonResponse({
            status: true,
            message: "Permissions retrieved successfully",
            data: rows.rows,
            pagination: { page, limit, total: count.rows[0].count },
        });
    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500,
        );
    }
};

// Create permission
/**
 * @swagger
 * /api/rbac/permissions:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a permission
 *     operationId: createRbacPermission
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
 *         description: Permission created successfully.
 *       '400':
 *         description: Invalid permission data.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.permissions.create");
        if ("response" in auth) return auth.response;
        if (!isSuperAdmin(auth.user))
            return jsonResponse({ status: false, message: "Only SUPER_ADMIN can create permissions" }, 403);
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const moduleId = body.moduleId;
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
        if (!isUuid(moduleId) || !name || name.length > 150 || !code || code.length > 150)
            return badRequest("Invalid permission data");
        if (!/^[A-Z][A-Z0-9_]*$/.test(code))
            return badRequest("Permission code must use uppercase letters, numbers, and underscores");
        const moduleRecord = await pool.query("SELECT id,is_active FROM rbac.modules WHERE id=$1", [moduleId]);
        if (!moduleRecord.rows[0]) return badRequest("Module not found");
        if (!moduleRecord.rows[0].is_active) return badRequest("Module is inactive");
        const result = await pool.query(
            `INSERT INTO rbac.permissions(module_id,name,code,description) VALUES($1,$2,$3,$4) RETURNING *`,
            [moduleId, name, code, typeof body.description === "string" ? body.description : null],
        );
        await audit(auth.user, "PERMISSION_CREATED", "rbac.permissions", result.rows[0].id, null, result.rows[0]);
        return jsonResponse({ status: true, message: "Permission created successfully", data: result.rows[0] }, 201);
    } catch (error) {
        console.error("Internal Server Error", error);
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500,
        );
    }
};
