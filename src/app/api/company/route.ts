import { NextRequest } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, notFound, readJson } from "@/app/api/rbac/_lib";
import { requirePermission, requireUser } from "@/lib/auth/authorize";
import { getCompanyProfile, updateCompanyProfile } from "./company.repository";
import { validateCompanyUpdate } from "./company.validation";

// Single company (CLAUDE.md §2): identity lives in the one row of core.company_profile (TASKS P6-01).

const NOT_SET_UP = "Company profile is not set up. Run the reference seed (npm run db:seed).";

/**
 * @swagger
 * /api/company:
 *   get:
 *     tags: [Company]
 *     summary: Get the company profile
 *     description: Any logged-in user. Returns the single row of `core.company_profile`.
 *     operationId: getCompanyProfile
 *     security:
 *       - CookieAuth: []
 *     responses:
 *       '200':
 *         description: Company profile.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: boolean, example: true }
 *                 message: { type: string, example: Company profile retrieved successfully }
 *                 data: { $ref: '#/components/schemas/CompanyProfile' }
 *       '401':
 *         description: Not logged in.
 *       '404':
 *         description: The company profile row does not exist (database not seeded).
 *       '500':
 *         description: Internal server error.
 *   patch:
 *     tags: [Company]
 *     summary: Update the company profile
 *     description: |
 *       Requires the permission `company.update` (seed: SUPER_ADMIN only). Send only the fields to change;
 *       nullable fields accept `null`. Unknown fields are refused. Written to `audit.audit_logs` as
 *       `COMPANY_PROFILE_UPDATED`.
 *     operationId: updateCompanyProfile
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             minProperties: 1
 *             properties:
 *               name: { type: string, maxLength: 200 }
 *               code: { type: string, maxLength: 80 }
 *               description: { type: string, nullable: true }
 *               legalName: { type: string, maxLength: 255, nullable: true }
 *               email: { type: string, format: email, nullable: true }
 *               phone: { type: string, maxLength: 30, nullable: true }
 *               address: { type: object, additionalProperties: true }
 *               timezone: { type: string, example: Asia/Kolkata }
 *               logoUrl: { type: string, nullable: true, description: http(s) URL or a path starting with / }
 *     responses:
 *       '200':
 *         description: Updated company profile.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: boolean, example: true }
 *                 message: { type: string, example: Company profile updated successfully }
 *                 data: { $ref: '#/components/schemas/CompanyProfile' }
 *       '400':
 *         description: Invalid JSON, no fields, unknown field or invalid value.
 *       '401':
 *         description: Not logged in.
 *       '403':
 *         description: Missing permission `company.update`.
 *       '404':
 *         description: The company profile row does not exist (database not seeded).
 *       '500':
 *         description: Internal server error.
 * components:
 *   schemas:
 *     CompanyProfile:
 *       type: object
 *       properties:
 *         name: { type: string, example: Indian Force Security Services }
 *         code: { type: string, example: IFSS-GROUP-00001 }
 *         description: { type: string, nullable: true }
 *         legal_name: { type: string, nullable: true }
 *         email: { type: string, nullable: true }
 *         phone: { type: string, nullable: true }
 *         address: { type: object, additionalProperties: true }
 *         timezone: { type: string, example: Asia/Kolkata }
 *         logo_url: { type: string, nullable: true }
 *         updated_by: { type: string, format: uuid, nullable: true }
 *         created_at: { type: string, format: date-time }
 *         updated_at: { type: string, format: date-time }
 */
export const GET = async () => {
    try {
        const auth = await requireUser();
        if ("response" in auth) return auth.response;

        const profile = await getCompanyProfile();
        if (!profile) return notFound(NOT_SET_UP);

        return jsonResponse({ status: true, message: "Company profile retrieved successfully", data: profile }, 200);
    } catch (error) {
        console.error("GET /api/company error:", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};

export const PATCH = async (request: NextRequest) => {
    try {
        const auth = await requirePermission("company.update");
        if ("response" in auth) return auth.response;

        const body = await readJson(request);
        if (!body) return badRequest("Invalid JSON body");

        const validation = validateCompanyUpdate(body);
        if (!validation.ok) return badRequest(validation.message);

        const result = await updateCompanyProfile(validation.value, auth.user.id);
        if (!result) return notFound(NOT_SET_UP);

        await audit(auth.user, "COMPANY_PROFILE_UPDATED", "core.company_profile", null, result.before, result.after);

        return jsonResponse({ status: true, message: "Company profile updated successfully", data: result.after }, 200);
    } catch (error) {
        console.error("PATCH /api/company error:", error);
        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
