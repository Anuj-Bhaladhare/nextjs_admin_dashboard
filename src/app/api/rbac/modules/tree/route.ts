import { jsonResponse } from "@/app/api/jsonResponse";
import { requirePermission } from "@/lib/auth/authorize";
import { pool } from "../../_lib";

// Return hierarchical module tree
/**
 * @swagger
 * /api/rbac/modules/tree:
 *   get:
 *     tags: [RBAC]
 *     summary: Return the hierarchical module tree
 *     operationId: getRbacModuleTree
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Hierarchical module tree retrieved successfully.
 *       '500':
 *         description: Internal server error.
 */
export const GET = async () => {
    try {
        const auth = await requirePermission("rbac.modules.read");
        if ("response" in auth) return auth.response;
        const result = await pool.query("SELECT * FROM rbac.modules ORDER BY sort_order ASC, name ASC");
        const byId = new Map(result.rows.map((row) => [row.id, { ...row, children: [] as unknown[] }]));
        const roots: unknown[] = [];
        for (const row of byId.values()) {
            if (row.parent_id && byId.has(row.parent_id)) byId.get(row.parent_id)!.children.push(row);
            else roots.push(row);
        }
        return jsonResponse({ status: true, message: "Module hierarchy retrieved successfully", data: roots });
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
