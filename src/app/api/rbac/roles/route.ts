import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, isAdmin, isSuperAdmin, isUuid, pagination, pool, readJson, requireActor } from "../_lib";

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
export const GET = async (request: NextRequest): Promise<NextResponse> => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const { page, limit, offset } = pagination(request);
        const search = request.nextUrl.searchParams.get("search")?.trim();
        const organizationId = request.nextUrl.searchParams.get("organizationId");
        const scope = request.nextUrl.searchParams.get("scope");
        const roleType = request.nextUrl.searchParams.get("roleType");
        const active = request.nextUrl.searchParams.get("isActive");
        const conditions: string[] = [];
        const values: unknown[] = [];
        if (isAdmin(auth.actor)) {
            if (!auth.actor.organization_id)
                return jsonResponse({ status: false, message: "Organization context is missing" }, 403);
            values.push(auth.actor.organization_id);
            conditions.push(`r.organization_id=$${values.length}`);
        } else if (organizationId) {
            if (!isUuid(organizationId)) return badRequest("Invalid organizationId");
            values.push(organizationId);
            conditions.push(`r.organization_id=$${values.length}`);
        } else if (scope === "GLOBAL") {
            conditions.push("r.organization_id IS NULL");
        } else if (scope === "ORGANIZATION") {
            conditions.push("r.organization_id IS NOT NULL");
        }
        if (search) {
            values.push(`%${search}%`);
            conditions.push(`(r.name ILIKE $${values.length} OR r.code ILIKE $${values.length})`);
        }
        if (roleType === "SYSTEM" || roleType === "CUSTOM") {
            values.push(roleType);
            conditions.push(`r.role_type=$${values.length}`);
        }
        if (active === "true" || active === "false") {
            values.push(active === "true");
            conditions.push(`r.is_active=$${values.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        values.push(limit, offset);
        const [rows, count] = await Promise.all([
            pool.query(
                `SELECT r.*, o.name AS organization_name FROM rbac.roles r LEFT JOIN core.organizations o ON o.id=r.organization_id ${where} ORDER BY r.name ASC LIMIT $${values.length - 1} OFFSET $${values.length}`,
                values,
            ),
            pool.query(`SELECT COUNT(*)::int AS count FROM rbac.roles r ${where}`, values.slice(0, -2)),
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
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON request body");
        const name = typeof body.name === "string" ? body.name.trim() : "";
        let organizationId: string | null;
        if (isAdmin(auth.actor)) {
            organizationId = auth.actor.organization_id;
            if (!organizationId)
                return jsonResponse({ status: false, message: "Organization context is missing" }, 403);
        } else {
            organizationId =
                body.organizationId === null || body.organizationId === undefined
                    ? null
                    : (body.organizationId as string);
            if (organizationId !== null && !isUuid(organizationId)) return badRequest("Invalid organizationId");
        }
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
        if (organizationId === null && isAdmin(auth.actor)) return forbidden();
        if (["SUPER_ADMIN", "ADMIN"].includes(code))
            return jsonResponse({ status: false, message: "Protected system role codes cannot be created" }, 403);
        if (organizationId) {
            const org = await pool.query("SELECT id,status FROM core.organizations WHERE id=$1", [organizationId]);
            if (!org.rows[0] || org.rows[0].status !== "ACTIVE")
                return badRequest("Organization not found or inactive");
        }
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const result = await client.query(
                `INSERT INTO rbac.roles(organization_id,name,code,description,role_type,is_system,is_active,created_by,updated_by)
                 VALUES($1,$2,$3,$4,'CUSTOM',FALSE,$5,$6,$6) RETURNING *`,
                [
                    organizationId,
                    name,
                    code,
                    typeof body.description === "string" ? body.description.trim() : null,
                    typeof body.isActive === "boolean" ? body.isActive : true,
                    auth.actor.id,
                ],
            );
            await client.query("COMMIT");
            await audit(auth.actor, "ROLE_CREATED", "rbac.roles", result.rows[0].id, null, result.rows[0]);
            return jsonResponse({ status: true, message: "Role created successfully", data: result.rows[0] }, 201);
        } catch (error) {
            await client.query("ROLLBACK");
            const dbError = error as { code?: string };
            if (dbError.code === "23505")
                return jsonResponse(
                    { status: false, message: "A role with this code already exists in the scope" },
                    409,
                );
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
