import { NextRequest, NextResponse } from "next/server";
import { jsonResponse } from "@/app/api/jsonResponse";
import { audit, badRequest, readJson } from "@/app/api/rbac/_lib";
import { requirePermission } from "@/lib/auth/authorize";
import { mqttConfig } from "@/lib/mqtt/mqtt.config";
import { publishLED } from "@/lib/mqtt/mqtt.service";

type LedCommand = "ON" | "OFF";

const isLedCommand = (value: unknown): value is LedCommand => {
    return value === "ON" || value === "OFF";
};

/**
 * @swagger
 * /api/led:
 *   post:
 *     tags:
 *       - Gate Control
 *     summary: Send an LED ON/OFF command to the device over MQTT
 *     description: |
 *       Publishes `ON` or `OFF` to the configured MQTT topic (`MQTT_TOPIC`, default `esp32/led`).
 *       Requires the permission `gate.control` (seed: SUPER_ADMIN, ADMIN, SUPERVISOR, GUARD; editable per role).
 *       Every successfully published command is written to
 *       `audit.audit_logs` with action `DEVICE_COMMAND_SENT`.
 *     operationId: sendLedCommand
 *     security:
 *       - CookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [command]
 *             properties:
 *               command:
 *                 type: string
 *                 enum: [ON, OFF]
 *                 example: ON
 *     responses:
 *       '200':
 *         description: Command published and audited.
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
 *                   example: LED ON command published
 *                 data:
 *                   type: object
 *                   properties:
 *                     command:
 *                       type: string
 *                       enum: [ON, OFF]
 *       '400':
 *         description: Invalid JSON body or command is not ON/OFF.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LedErrorResponse'
 *       '401':
 *         description: Not logged in, or the session is invalid/revoked.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LedErrorResponse'
 *       '403':
 *         description: Logged in, but the role does not have the permission `gate.control`.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LedErrorResponse'
 *       '500':
 *         description: Command was published, but writing the audit row failed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LedErrorResponse'
 *       '503':
 *         description: MQTT broker unreachable or publish failed (nothing was sent, nothing audited).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LedErrorResponse'
 * components:
 *   schemas:
 *     LedErrorResponse:
 *       type: object
 *       properties:
 *         status:
 *           type: boolean
 *           example: false
 *         message:
 *           type: string
 *           example: Unauthorized
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
    try {
        // CLAUDE.md §7: hardware commands require the gate-control permission.
        const auth = await requirePermission("gate.control");

        if ("response" in auth) {
            return auth.response;
        }

        const body = await readJson(request);

        if (!body) {
            return badRequest("Invalid JSON request body");
        }

        const command = body.command;

        if (!isLedCommand(command)) {
            return badRequest("Invalid LED command. Allowed values: ON, OFF");
        }

        try {
            await publishLED(command);
        } catch (error) {
            console.error("LED MQTT publish failed:", error instanceof Error ? error.message : error);

            return jsonResponse({ status: false, message: "MQTT communication failed" }, 503);
        }

        try {
            await audit(auth.user, "DEVICE_COMMAND_SENT", "mqtt.led", null, null, { command, topic: mqttConfig.topic });
        } catch (error) {
            console.error("LED command audit failed:", error instanceof Error ? error.message : error);

            return jsonResponse(
                { status: false, message: "Command was sent, but the audit record could not be saved" },
                500,
            );
        }

        return jsonResponse(
            {
                status: true,
                message: `LED ${command} command published`,
                data: { command },
            },
            200,
        );
    } catch (error) {
        console.error("LED route error:", error instanceof Error ? error.message : error);

        return jsonResponse({ status: false, message: "Internal Server Error" }, 500);
    }
};
