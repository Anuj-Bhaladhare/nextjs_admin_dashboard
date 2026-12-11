// Unit tests for src/lib/auth/authorize.ts and its delegates (TASKS P4-07).
// Session and database are mocked; the SQL itself is tested in authorize.db.test.ts.

import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const query = vi.fn();

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("@/lib/db/client", () => ({ getPostgresPool: () => ({ query }) }));
vi.mock("next/navigation", () => ({
    redirect: (url: string) => {
        throw new Error(`REDIRECT:${url}`);
    },
}));

const USER = { id: "u-1", role: "GUARD", roleName: "Guard", sessionId: "s-1", roleId: "r-guard" };
const SUPER = { ...USER, id: "u-0", role: "SUPER_ADMIN", roleName: "SUPER ADMIN", roleId: "r-super" };
const ADMIN = { ...USER, id: "u-2", role: "ADMIN", roleName: "ADMIN", roleId: "r-admin" };

function grant(...codes: string[]) {
    query.mockResolvedValue({ rows: codes.map((code) => ({ code })) });
}

async function load() {
    return import("@/lib/auth/authorize");
}

async function statusOf(result: object) {
    if (!("response" in result) || !(result.response instanceof Response)) {
        return null;
    }
    return { status: result.response.status, body: await result.response.json() };
}

describe("authorize.ts", () => {
    beforeEach(() => {
        vi.resetModules();
        getCurrentUser.mockReset();
        query.mockReset();
    });

    it("logged out → requireUser and requirePermission return 401", async () => {
        getCurrentUser.mockResolvedValue(null);
        const { requireUser, requirePermission } = await load();

        expect(await statusOf(await requireUser())).toEqual({ status: 401, body: { status: false, message: "Unauthorized" } });
        expect(await statusOf(await requirePermission("dashboard.read"))).toEqual({ status: 401, body: { status: false, message: "Unauthorized" } });
        expect(query).not.toHaveBeenCalled();
    });

    it("direct permission → allowed; the permission query gets the user's role id", async () => {
        getCurrentUser.mockResolvedValue(USER);
        grant("dashboard.read", "gate.control");
        const { requirePermission } = await load();

        const result = await requirePermission("gate.control");
        expect(result).toEqual({ user: USER });
        expect(query).toHaveBeenCalledTimes(1);
        expect(query.mock.calls[0][1]).toEqual(["r-guard"]);
    });

    it("missing permission → 403", async () => {
        getCurrentUser.mockResolvedValue(USER);
        grant("dashboard.read");
        const { requirePermission } = await load();

        expect(await statusOf(await requirePermission("users.delete"))).toEqual({ status: 403, body: { status: false, message: "Forbidden" } });
    });

    it("inherited / inactive permissions: only codes returned by the effective-permission query count", async () => {
        // The query returns inherited codes and omits inactive permissions/modules (proved in authorize.db.test.ts).
        getCurrentUser.mockResolvedValue(USER);
        grant("visitors.read");
        const { hasPermission } = await load();

        expect(await hasPermission(USER, "visitors.read")).toBe(true);
        expect(await hasPermission(USER, "visitors.delete")).toBe(false);
    });

    it("SUPER_ADMIN bypass → allowed without querying permissions", async () => {
        getCurrentUser.mockResolvedValue(SUPER);
        const { requirePermission, hasPermission } = await load();

        expect(await requirePermission("anything.at.all")).toEqual({ user: SUPER });
        expect(await hasPermission(SUPER, [], { all: true })).toBe(true);
        expect(query).not.toHaveBeenCalled();
    });

    it("a role whose NAME looks like super admin is not a bypass (codes only)", async () => {
        const spoof = { ...USER, role: "SUPER ADMIN", roleName: "SUPER_ADMIN" };
        getCurrentUser.mockResolvedValue(spoof);
        grant();
        const { requirePermission } = await load();

        expect((await statusOf(await requirePermission("users.read")))?.status).toBe(403);
    });

    it("code lists: any-of by default, all-of with { all: true }; empty list is denied", async () => {
        getCurrentUser.mockResolvedValue(USER);
        grant("visitors.read", "visitors.create");
        const { hasPermission } = await load();

        expect(await hasPermission(USER, ["users.read", "visitors.read"])).toBe(true);
        expect(await hasPermission(USER, ["users.read", "visitors.read"], { all: true })).toBe(false);
        expect(await hasPermission(USER, ["visitors.read", "visitors.create"], { all: true })).toBe(true);
        expect(await hasPermission(USER, [])).toBe(false);
    });

    it("the SQL walks inheritance child → parent, cycle-safe, active permissions/modules only", async () => {
        const { EFFECTIVE_PERMISSIONS_SQL } = await load();

        expect(EFFECTIVE_PERMISSIONS_SQL).toMatch(/WITH RECURSIVE/);
        expect(EFFECTIVE_PERMISSIONS_SQL).toMatch(/\bUNION\b(?!\s+ALL)/);
        expect(EFFECTIVE_PERMISSIONS_SQL).toMatch(/inheritance\.child_role_id = role_tree\.role_id/);
        expect(EFFECTIVE_PERMISSIONS_SQL).toMatch(/permissions\.is_active = TRUE/);
        expect(EFFECTIVE_PERMISSIONS_SQL).toMatch(/modules\.is_active = TRUE/);
    });
});

describe("delegates keep their external behaviour", () => {
    beforeEach(() => {
        vi.resetModules();
        getCurrentUser.mockReset();
        query.mockReset();
    });

    it("requireRole: /login when logged out, /dashboard when the code is not allowed, user otherwise", async () => {
        const { requireRole } = await import("@/lib/auth/permissions");

        getCurrentUser.mockResolvedValue(null);
        await expect(requireRole(["SUPER_ADMIN", "ADMIN"])).rejects.toThrow("REDIRECT:/login");

        getCurrentUser.mockResolvedValue(USER);
        await expect(requireRole(["SUPER_ADMIN", "ADMIN"])).rejects.toThrow("REDIRECT:/dashboard");

        getCurrentUser.mockResolvedValue(ADMIN);
        await expect(requireRole(["SUPER_ADMIN", "ADMIN"])).resolves.toEqual(ADMIN);
    });
});
