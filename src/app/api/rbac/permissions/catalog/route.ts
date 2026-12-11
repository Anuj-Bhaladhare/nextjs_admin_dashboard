import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { pool, requireActor } from "../../_lib";

// Return grouped permission catalog
/**
 * @swagger
 * /api/rbac/permissions/catalog:
 *   get:
 *     tags: [RBAC]
 *     summary: Return the grouped permission catalog
 *     operationId: getRbacPermissionCatalog
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Grouped permission catalog retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async (request: NextRequest) => {
    try {
        const auth = await requireActor();
        if ("response" in auth) return auth.response;
        const active = request.nextUrl.searchParams.get("isActive");
        const values: unknown[] = [];
        let where = "";
        if (active === "true" || active === "false") {
            values.push(active === "true");
            where = "WHERE p.is_active=$1";
        }
        const result = await pool.query(
            `SELECT m.id AS module_id,m.name AS module_name,m.code AS module_code,
                    p.id,p.name,p.code,p.description,p.is_active
               FROM rbac.modules m LEFT JOIN rbac.permissions p ON p.module_id=m.id
               ${where} ORDER BY m.sort_order,m.name,p.name`,
            values,
        );
        const catalog = new Map<string, { moduleId: string; name: string; code: string; permissions: unknown[] }>();
        for (const row of result.rows) {
            if (!catalog.has(row.module_id))
                catalog.set(row.module_id, {
                    moduleId: row.module_id,
                    name: row.module_name,
                    code: row.module_code,
                    permissions: [],
                });
            if (row.id)
                catalog
                    .get(row.module_id)!
                    .permissions.push({
                        id: row.id,
                        name: row.name,
                        code: row.code,
                        description: row.description,
                        isActive: row.is_active,
                    });
        }
        return jsonResponse({
            status: true,
            message: "Permission catalog retrieved successfully",
            data: [...catalog.values()],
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
