import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { audit, badRequest, isSuperAdmin, pagination, pool, readJson } from "../_lib";

// List all modules
/**
 * @swagger
 * /api/rbac/modules:
 *   get:
 *     tags: [RBAC]
 *     summary: List all modules
 *     operationId: listRbacModules
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Modules retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.modules.read");
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const search = request.nextUrl.searchParams.get("search")?.trim();
        const parentId = request.nextUrl.searchParams.get("parentId");
        const isActiveRaw = request.nextUrl.searchParams.get("isActive");
        const conditions: string[] = [];
        const values: unknown[] = [];
        if (search) {
            values.push(`%${search}%`);
            conditions.push(`(name ILIKE $${values.length} OR code ILIKE $${values.length})`);
        }
        if (parentId) {
            if (!/^[0-9a-f-]{36}$/i.test(parentId)) return badRequest("Invalid parentId");
            values.push(parentId);
            conditions.push(`parent_id = $${values.length}`);
        }
        if (isActiveRaw === "true" || isActiveRaw === "false") {
            values.push(isActiveRaw === "true");
            conditions.push(`is_active = $${values.length}`);
        }
        values.push(limit, offset);
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT * FROM rbac.modules ${where} ORDER BY sort_order ASC, name ASC LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(`SELECT COUNT(*)::int AS count FROM rbac.modules ${where}`, values.slice(0, -2)),
        ]);
        return jsonResponse({
            status: true,
            message: "Modules retrieved successfully",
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

// Create a module
/**
 * @swagger
 * /api/rbac/modules:
 *   post:
 *     tags: [RBAC]
 *     summary: Create a module
 *     operationId: createRbacModule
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
 *         description: Module created successfully.
 *       '400':
 *         description: Invalid module data.
 *       '500':
 *         description: Internal server error.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requirePermission("rbac.modules.create");
        if ("response" in auth) return auth.response;
        if (!isSuperAdmin(auth.user))
            return jsonResponse({ status: false, message: "Only SUPER_ADMIN can create modules" }, 403);
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
        if (!name || name.length > 150) return badRequest("Invalid module name");
        if (!code || code.length > 100) return badRequest("Invalid module code");
        const parentId = body.parentId === null || body.parentId === undefined ? null : body.parentId;
        if (parentId !== null && (typeof parentId !== "string" || !/^[0-9a-f-]{36}$/i.test(parentId)))
            return badRequest("Invalid parentId");
        if (parentId) {
            const parent = await pool.query("SELECT id FROM rbac.modules WHERE id = $1", [parentId]);
            if (!parent.rows[0]) return badRequest("Parent module not found");
        }
        const result = await pool.query(
            `INSERT INTO rbac.modules (name, code, description, parent_id, icon, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
            [
                name,
                code,
                typeof body.description === "string" ? body.description : null,
                parentId,
                typeof body.icon === "string" ? body.icon : null,
                Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
            ],
        );
        await audit(auth.user, "MODULE_CREATED", "rbac.modules", result.rows[0].id, null, result.rows[0]);
        return jsonResponse({ status: true, message: "Module created successfully", data: result.rows[0] }, 201);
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
