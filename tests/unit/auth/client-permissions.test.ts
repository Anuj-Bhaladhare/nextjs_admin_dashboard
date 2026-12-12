import { describe, expect, it } from "vitest";
import { userCan } from "@/lib/auth/client-permissions";

describe("userCan (UI hint, mirrors hasPermission)", () => {
    it("no user or no permissions → false", () => {
        expect(userCan(null, "company.update")).toBe(false);
        expect(userCan(undefined, "company.update")).toBe(false);
        expect(userCan({}, "company.update")).toBe(false);
        expect(userCan({ permissions: null }, "company.update")).toBe(false);
    });

    it("listed code → true; other codes → false", () => {
        const admin = { permissions: ["company.read", "settings.read"], is_super_admin: false };
        expect(userCan(admin, "settings.read")).toBe(true);
        expect(userCan(admin, "company.update")).toBe(false);
        expect(userCan(admin, "settings")).toBe(false);
    });

    it("SUPER_ADMIN passes every code, even one missing from the list", () => {
        expect(userCan({ permissions: [], is_super_admin: true }, "company.update")).toBe(true);
    });
});
