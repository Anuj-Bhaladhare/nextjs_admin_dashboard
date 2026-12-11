import bcrypt from "bcryptjs"
import { NextResponse } from "next/server";

import { randomUUID } from "node:crypto";
import { getPostgresPool } from "@/lib/db/client";
import { createAccessToken } from "@/lib/auth/jwt"
import { hashAccessToken } from "@/lib/auth/session";
import { ACCESS_TOKEN_COOKIE, ACCESS_TOKEN_MAX_AGE } from "@/lib/auth/cookie";

import LoginRepository from "./login.repository";
import { LoginBody } from "./login.types";
import { jsonResponse } from "@/app/api/jsonResponse";

// Failed-login lockout (TASKS P1-04).
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

// bcrypt hash (cost 12, same as stored passwords) of a random throwaway value.
// Compared against when the email is unknown so the response time does not reveal
// whether an account exists. It matches no real password.
const DUMMY_PASSWORD_HASH = "$2b$12$qdBTQthr6xu1s1uBmRm0f.cZle7Vti26uVSqTPawHPjorRnCBejvK";

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
const ACCOUNT_UNAVAILABLE_MESSAGE = "This account cannot sign in. Please contact your administrator.";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const [{
    getUserByEmail,
    getActiveRoleByUserId,
    recordFailedLogin,
    recordSuccessfulLogin,
}] = LoginRepository();

const invalidCredentials = () => {
    return jsonResponse(
        { status: false, error: INVALID_CREDENTIALS_MESSAGE },
        401,
    );
};

const accountUnavailable = () => {
    return jsonResponse(
        { status: false, error: ACCOUNT_UNAVAILABLE_MESSAGE },
        403,
    );
};

// A malformed stored hash counts as a wrong password instead of an error.
const passwordMatches = async (password: string, hash: string | null) => {
    try {
        return await bcrypt.compare(password, hash ?? DUMMY_PASSWORD_HASH);
    } catch {
        return false;
    }
};


/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     tags:
 *       - Authentication
 *     summary: User login
 *     description: >
 *       Authenticates a user using their email and password.
 *       Email is trimmed and matched case-insensitively.
 *       Unknown email, wrong password and a temporarily locked account all return the
 *       same 401 response, so the response does not reveal whether an account exists.
 *       The password is checked before the account status.
 *       After 5 consecutive wrong passwords the account is locked for 15 minutes.
 *       On success a session is created, an access token is generated and stored in an
 *       HttpOnly cookie, the failure counter is reset and last_login_at is updated.
 *       The role used for the session is the oldest active, non-expired assignment of an active role.
 *     operationId: loginUser
 *
 *     requestBody:
 *       required: true
 *       description: User credentials required for login.
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 255
 *                 description: User email address.
 *                 example: admin@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 8
 *                 description: User password (minimum 8 characters).
 *                 example: SecurePass123!
 *
 *     responses:
 *       '200':
 *         description: User login successful. Access token is set in the cookie.
 *         headers:
 *           Set-Cookie:
 *             description: HttpOnly access token cookie.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: true
 *                 access_token:
 *                   type: string
 *                   example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.KMUFsIDTnFmyG3nMiGM6H9FNFUROf3wh7SmqJp-QV30
 *                 message:
 *                   type: string
 *                   example: User Login Success..!
 *
 *       '400':
 *         description: Invalid request body, email format or password length.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   examples:
 *                     - Request body must be valid JSON.
 *                     - Email and password are required.
 *                     - Please provide a valid email address.
 *                     - Password must be at least 8 characters long.
 *
 *       '401':
 *         description: >
 *           Unknown email, wrong password, or account temporarily locked after too many
 *           failed attempts. Always the same body.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Invalid email or password.
 *
 *       '403':
 *         description: >
 *           Password is correct, but the account is not ACTIVE or has no active role.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: This account cannot sign in. Please contact your administrator.
 *
 *       '500':
 *         description: Internal server error or access token generation failure.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   examples:
 *                     - Internal Server Error
 *                     - Unable to generate access token.
 */
export const POST = async (request: Request): Promise<NextResponse> => {
    try {

        let body: LoginBody;

        try {
            body = await request.json();
        } catch {
            return jsonResponse(
                {
                    status: false,
                    error: "Request body must be valid JSON."
                },
                400,
            );
        }

        const email = body?.email;
        const password = body?.password;

        if (typeof email !== "string" || typeof password !== "string") {
            return jsonResponse(
                {
                    status: false,
                    error: "Email and password are required."
                },
                400
            );
        }

        // Normalize email
        const normalizedEmail = email.trim().toLowerCase();

        if (!normalizedEmail || normalizedEmail.length > 255 || !EMAIL_PATTERN.test(normalizedEmail)) {
            return jsonResponse(
                { status: false, error: "Please provide a valid email address." },
                400
            );
        }

        if (password.length < 8) {
            return jsonResponse(
                { status: false, error: "Password must be at least 8 characters long." },
                400
            );
        }

        const user = await getUserByEmail(normalizedEmail);

        // Unknown email: spend the same bcrypt time, then the generic answer.
        if (!user) {
            await passwordMatches(password, DUMMY_PASSWORD_HASH);
            return invalidCredentials();
        }

        const passwordIsCorrect = await passwordMatches(password, user.password_hash);

        // Locked: the same generic answer, even with the correct password; no extra count.
        if (user.is_locked) {
            return invalidCredentials();
        }

        if (!passwordIsCorrect) {
            await recordFailedLogin(user.id, MAX_FAILED_LOGIN_ATTEMPTS, LOCKOUT_MINUTES);
            return invalidCredentials();
        }

        // Only after the password is verified may the response depend on account state.
        if (user.status !== "ACTIVE") {
            return accountUnavailable();
        }

        const role = await getActiveRoleByUserId(user.id);

        if (!role) {
            return accountUnavailable();
        }

        // Single organization: the token carries the role CODE (authorization uses codes, never names).
        const sessionId = randomUUID();
        const jwt_token = await createAccessToken({
            userId: user.id,
            roleId: role.id,
            userRole: role.code,
            sessionId,
        });

        if (!jwt_token) {
            return jsonResponse(
                {
                    status: false,
                    message: "Unable to generate access token."
                },
                500
            );
        }

        const expiresAt = new Date(Date.now() + ACCESS_TOKEN_MAX_AGE * 1000);

        await getPostgresPool().query(
            `INSERT INTO auth.sessions
                (id, user_id, token_hash, user_agent, expires_at)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                sessionId,
                user.id,
                hashAccessToken(jwt_token),
                request.headers.get("user-agent")?.slice(0, 1000) ?? null,
                expiresAt,
            ],
        );

        await recordSuccessfulLogin(user.id);

        const response = jsonResponse(
            {
                status: true,
                access_token: jwt_token,
                message: "User Login Success..!"
            },
            200,
        );

        response.cookies.set(ACCESS_TOKEN_COOKIE, jwt_token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: ACCESS_TOKEN_MAX_AGE,
        });

        return response;

    } catch (error) {
        console.error("Login failed:", error instanceof Error ? error.message : "unknown error");
        return jsonResponse(
            {
                status: false,
                message: "Internal Server Error",
            },
            500
        );
    }
}
