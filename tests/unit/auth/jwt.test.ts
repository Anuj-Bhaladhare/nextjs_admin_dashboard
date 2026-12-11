// Unit tests for src/lib/auth/jwt.ts (TASKS P0-09, docs/TESTING.md §1).
// jwt.ts reads JWT_SECRET when the module is loaded, so every test sets the environment first and then
// imports a fresh copy of the module (vi.resetModules).

import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "unit-test-secret-0123456789abcdef0123456789abcdef";
const ISSUER = "securegate-test";
const AUDIENCE = "securegate-test-clients";

const PAYLOAD = {
    userId: "11111111-1111-4111-8111-111111111111",
    roleId: "22222222-2222-4222-8222-222222222222",
    userRole: "SUPER_ADMIN",
    sessionId: "33333333-3333-4333-8333-333333333333",
};

// secret "" simulates a missing JWT_SECRET.
async function loadJwt(secret: string = SECRET) {
    vi.resetModules();
    vi.stubEnv("JWT_SECRET", secret);
    vi.stubEnv("JWT_ISSUER", ISSUER);
    vi.stubEnv("JWT_AUDIENCE", AUDIENCE);
    return import("@/lib/auth/jwt");
}

// Signs a token like createAccessToken does, but with chosen claims / expiry.
async function signRaw(claims: Record<string, unknown>, options: { subject?: string; jti?: string; expires?: string | number } = {}) {
    let jwt = new SignJWT(claims)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt();
    if (options.subject) jwt = jwt.setSubject(options.subject);
    if (options.jti) jwt = jwt.setJti(options.jti);
    if (options.expires !== undefined) jwt = jwt.setExpirationTime(options.expires);
    return jwt.sign(new TextEncoder().encode(SECRET));
}

describe("src/lib/auth/jwt.ts", () => {
    beforeEach(() => {
        vi.useRealTimers();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.useRealTimers();
    });

    it("creates a token that verifies back to the same payload", async () => {
        const { createAccessToken, verifyAccessToken } = await loadJwt();
        const token = await createAccessToken(PAYLOAD);

        expect(token.split(".")).toHaveLength(3);
        await expect(verifyAccessToken(token)).resolves.toEqual(PAYLOAD);
    });

    it("P4-01: the token has no organization claim and carries the role CODE", async () => {
        const { createAccessToken } = await loadJwt();
        const token = await createAccessToken(PAYLOAD);
        const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));

        expect(claims).not.toHaveProperty("organizationId");
        expect(Object.keys(claims).some((key) => key.toLowerCase().includes("organization"))).toBe(false);
        expect(claims).toMatchObject({ sub: PAYLOAD.userId, jti: PAYLOAD.sessionId, roleId: PAYLOAD.roleId, userRole: "SUPER_ADMIN" });
        expect(Object.keys(claims).sort()).toEqual(["aud", "exp", "iat", "iss", "jti", "roleId", "sub", "userId", "userRole"]);
    });

    it("P4-01: a token without any organization claim verifies", async () => {
        const { verifyAccessToken } = await loadJwt();
        const token = await signRaw({ roleId: PAYLOAD.roleId, userRole: "GUARD" }, { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId, expires: "1h" });

        await expect(verifyAccessToken(token)).resolves.toEqual({ ...PAYLOAD, userRole: "GUARD" });
    });

    it("P4-01: a pre-cut-over token with organizationId still verifies, but the claim is not returned", async () => {
        const { verifyAccessToken } = await loadJwt();
        const legacy = await signRaw(
            { roleId: PAYLOAD.roleId, organizationId: "44444444-4444-4444-8444-444444444444", userRole: "SUPER ADMIN" },
            { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId, expires: "1h" },
        );
        const result = await verifyAccessToken(legacy);

        expect(result).toEqual({ ...PAYLOAD, userRole: "SUPER ADMIN" });
        expect(result).not.toHaveProperty("organizationId");
    });

    it("rejects a token signed with a different secret", async () => {
        const other = await loadJwt("a-completely-different-secret-value-xyz-0123456789");
        const foreignToken = await other.createAccessToken(PAYLOAD);

        const { verifyAccessToken } = await loadJwt();
        await expect(verifyAccessToken(foreignToken)).resolves.toBeNull();
    });

    it("rejects a tampered token", async () => {
        const { createAccessToken, verifyAccessToken } = await loadJwt();
        const [header, , signature] = (await createAccessToken(PAYLOAD)).split(".");
        const forgedBody = Buffer.from(JSON.stringify({ ...PAYLOAD, userRole: "ADMIN", sub: PAYLOAD.userId })).toString("base64url");

        await expect(verifyAccessToken(`${header}.${forgedBody}.${signature}`)).resolves.toBeNull();
    });

    it("rejects an expired token (7-day lifetime)", async () => {
        const { createAccessToken, verifyAccessToken } = await loadJwt();
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
        const token = await createAccessToken(PAYLOAD);

        vi.setSystemTime(new Date("2026-01-07T23:59:00Z"));
        await expect(verifyAccessToken(token)).resolves.toEqual(PAYLOAD);

        vi.setSystemTime(new Date("2026-01-08T00:01:00Z"));
        await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it("rejects tokens with a wrong issuer or audience", async () => {
        const { createAccessToken, verifyAccessToken } = await loadJwt();
        const token = await createAccessToken(PAYLOAD);

        vi.stubEnv("JWT_ISSUER", "someone-else");
        await expect(verifyAccessToken(token)).resolves.toBeNull();

        vi.stubEnv("JWT_ISSUER", ISSUER);
        vi.stubEnv("JWT_AUDIENCE", "other-audience");
        await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it.each([
        ["sub", { roleId: PAYLOAD.roleId, userRole: "SUPER_ADMIN" }, { jti: PAYLOAD.sessionId }],
        ["jti", { roleId: PAYLOAD.roleId, userRole: "SUPER_ADMIN" }, { subject: PAYLOAD.userId }],
        ["roleId", { userRole: "SUPER_ADMIN" }, { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId }],
        ["userRole", { roleId: PAYLOAD.roleId }, { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId }],
        ["roleId of wrong type", { roleId: 7, userRole: "SUPER_ADMIN" }, { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId }],
        ["userRole of wrong type", { roleId: PAYLOAD.roleId, userRole: ["SUPER_ADMIN"] }, { subject: PAYLOAD.userId, jti: PAYLOAD.sessionId }],
    ])("rejects a validly signed token with missing/invalid claim: %s", async (_name, claims, ids) => {
        const { verifyAccessToken } = await loadJwt();
        const token = await signRaw(claims, { ...ids, expires: "1h" });

        await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it("rejects garbage input", async () => {
        const { verifyAccessToken } = await loadJwt();

        await expect(verifyAccessToken("")).resolves.toBeNull();
        await expect(verifyAccessToken("not.a.jwt")).resolves.toBeNull();
    });

    it("refuses to load without JWT_SECRET", async () => {
        await expect(loadJwt("")).rejects.toThrow("JWT_SECRET is Not Configured");
    });
});
