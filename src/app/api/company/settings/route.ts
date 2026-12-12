import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, readJson } from "@/app/api/rbac/_lib";
import { requirePermission } from "@/lib/auth/authorize";
import { listAppSettings, upsertAppSetting } from "../company.repository";
import { validateSettingInput } from "../company.validation";

// App settings: key/value rows in core.app_settings (TASKS P6-02). Same body keys and checks as the
// former per-tenant settings route.

/**
 * @swagger
 * /api/company/settings:
 *   get:
 *     tags: [Company]
 *     summary: List the application settings
 *     description: Requires the permission `settings.read`. Returns every row of `core.app_settings` (empty list if none).
 *     operationId: listCompanySettings
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Settings, ordered by key.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: boolean, example: true }
 *                 message: { type: string, example: Settings retrieved successfully }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/AppSetting' }
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Missing permission `settings.read`.
 *       '500':
 *         description: Internal server error.
 *   put:
 *     tags: [Company]
 *     summary: Create or replace one application setting
 *     description: |
 *       Requires the permission `settings.update` (seed: SUPER_ADMIN only). Creates the key if it does not
 *       exist, otherwise replaces its value. Written to `audit.audit_logs` as `APP_SETTING_UPDATED`.
 *     operationId: upsertCompanySetting
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [setting_key, setting_value]
 *             properties:
 *               setting_key: { type: string, maxLength: 150, example: notifications }
 *               setting_value:
 *                 description: Any JSON value except a falsy one (false, 0, "", null count as missing — wrap them in an object).
 *                 example: { email: true }
 *     responses:
 *       '200':
 *         description: The stored setting.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: boolean, example: true }
 *                 message: { type: string, example: Setting updated successfully }
 *                 data: { $ref: '#/components/schemas/AppSetting' }
 *       '400':
 *         description: Invalid JSON or incomplete payload.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Missing permission `settings.update`.
 *       '500':
 *         description: Internal server error.
 * components:
 *   schemas:
 *     AppSetting:
 *       type: object
 *       properties:
 *         setting_key: { type: string }
 *         setting_value: {}
 *         updated_by: { type: string, format: uuid, nullable: true }
 *         created_at: { type: string, format: date-time }
 *         updated_at: { type: string, format: date-time }
 */
export const GET = async () => {
    try {
        const auth = await requirePermission("settings.read");
        if ("response" in auth) return auth.response;

        const settings = await listAppSettings();
        return jsonResponse({ status: true, message: "Settings retrieved successfully", data: settings }, 200);
    } catch (error) {
        console.error("GET /api/company/settings error:", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};

export const PUT = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("settings.update");
        if ("response" in auth) return auth.response;

        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON body");

        const validation = validateSettingInput(body);
        if (!validation.ok) return badRequest(validation.message);

        const { settingKey, settingValue } = validation.value;
        const result = await upsertAppSetting(settingKey, settingValue, auth.user.id);

        await audit(auth.user, "APP_SETTING_UPDATED", "core.app_settings", null, result.before, result.after);

        return jsonResponse({ status: true, message: "Setting updated successfully", data: result.after }, 200);
    } catch (error) {
        console.error("PUT /api/company/settings error:", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
