// Unit tests for src/app/api/rbac/_lib.ts after the organization removal (TASKS P5-01).
// The pool is mocked: each test queues the rows the next queries return, and the SQL text and
// parameters are inspected to make sure no organization filter is left.

import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();

vi.mock("@/lib/db/client", () => ({ getPostgresPool: () => ({ query }) }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));

type Actor = { id: string; role: string; sessionId: string; roleId: string };

const SUPER: Actor = { id: "u-0", role: "SUPER_ADMIN", sessionId: "s-0", roleId: "10000000-0000-4000-8000-000000000000" };
const ADMIN: Actor = { id: "u-1", role: "ADMIN", sessionId: "s-1", roleId: "20000000-0000-4000-8000-000000000000" };
const GUARD: Actor = { id: "u-2", role: "GUARD", sessionId: "s-2", roleId: "30000000-0000-4000-8000-000000000000" };
// Display names must never grant anything: only the code counts.
const SUPER_BY_NAME: Actor = { ...GUARD, role: "SUPER ADMIN" };

const ROLE_ID = "40000000-0000-4000-8000-000000000000";
const P1 = "50000000-0000-4000-8000-000000000001";
const P2 = "50000000-0000-4000-8000-000000000002";
const P3 = "50000000-0000-4000-8000-000000000003";

const CUSTOM_ROLE = { id: ROLE_ID, organization_id: null, name: "Guard", code: "GUARD", role_type: "CUSTOM", is_system: false, is_active: true };
const SYSTEM_ROLE = { ...CUSTOM_ROLE, name: "ADMIN", code: "ADMIN", role_type: "SYSTEM", is_system: true };

function rows(...list: unknown[]) {
    return { rows: list };
}

async function load() {
    return import("@/app/api/rbac/_lib");
}

function allSql(): string {
    return query.mock.calls.map((call) => String(call[0])).join("\n");
}

describe("rbac/_lib.ts", () => {
    beforeEach(() => {
        vi.resetModules();
        query.mockReset();
    });

    describe("isSuperAdmin / isAdmin compare role codes", () => {
        it("matches the codes only", async () => {
            const lib = await load();
            expect(lib.isSuperAdmin(SUPER)).toBe(true);
            expect(lib.isAdmin(ADMIN)).toBe(true);
            expect(lib.isSuperAdmin(ADMIN)).toBe(false);
            expect(lib.isAdmin(SUPER)).toBe(false);
            expect(lib.isSuperAdmin(SUPER_BY_NAME)).toBe(false);
            expect(lib.isSuperAdmin({ ...GUARD, role: "super_admin" })).toBe(false);
        });
    });

    describe("roleVisibleTo", () => {
        it("SUPER_ADMIN sees a custom role and a system role", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE)).mockResolvedValueOnce(rows(SYSTEM_ROLE));
            expect(await lib.roleVisibleTo(SUPER, ROLE_ID)).toEqual(CUSTOM_ROLE);
            expect(await lib.roleVisibleTo(SUPER, ROLE_ID)).toEqual(SYSTEM_ROLE);
        });

        it("ADMIN sees every role, system roles included (read-only is enforced by canModifyRole)", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE)).mockResolvedValueOnce(rows(SYSTEM_ROLE));
            expect(await lib.roleVisibleTo(ADMIN, ROLE_ID)).toEqual(CUSTOM_ROLE);
            expect(await lib.roleVisibleTo(ADMIN, ROLE_ID)).toEqual(SYSTEM_ROLE);
        });

        it("a role that belongs to no organization is visible to ADMIN (no organization filter)", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows({ ...CUSTOM_ROLE, organization_id: null }));
            expect(await lib.roleVisibleTo(ADMIN, ROLE_ID)).not.toBeNull();
            expect(query.mock.calls[0][1]).toEqual([ROLE_ID]);
            expect(String(query.mock.calls[0][0])).not.toMatch(/WHERE[^]*organization_id/i);
        });

        it("unknown role → null", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows());
            expect(await lib.roleVisibleTo(SUPER, ROLE_ID)).toBeNull();
        });

        it("any actor the route admitted (requirePermission) reads the role; no role-code gate of its own", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE)).mockResolvedValueOnce(rows(SYSTEM_ROLE));
            expect(await lib.roleVisibleTo(GUARD, ROLE_ID)).toEqual(CUSTOM_ROLE);
            expect(await lib.roleVisibleTo(SUPER_BY_NAME, ROLE_ID)).toEqual(SYSTEM_ROLE);
        });
    });

    describe("canModifyRole", () => {
        it("SUPER_ADMIN: every role; everyone else (ADMIN or a custom role with the permission): non-system only", async () => {
            const lib = await load();
            expect(lib.canModifyRole(SUPER, SYSTEM_ROLE)).toBe(true);
            expect(lib.canModifyRole(SUPER, CUSTOM_ROLE)).toBe(true);
            expect(lib.canModifyRole(ADMIN, CUSTOM_ROLE)).toBe(true);
            expect(lib.canModifyRole(ADMIN, SYSTEM_ROLE)).toBe(false);
            expect(lib.canModifyRole(GUARD, CUSTOM_ROLE)).toBe(true);
            expect(lib.canModifyRole(GUARD, SYSTEM_ROLE)).toBe(false);
            expect(lib.canModifyRole(SUPER_BY_NAME, SYSTEM_ROLE)).toBe(false);
        });
    });

    describe("validatePermissionAssignment", () => {
        it("role not visible → ROLE_NOT_FOUND_OR_OUT_OF_SCOPE", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows());
            const result = await lib.validatePermissionAssignment(SUPER, ROLE_ID, [P1]);
            expect(result).toMatchObject({ valid: false, reason: "ROLE_NOT_FOUND_OR_OUT_OF_SCOPE" });
        });

        it("ADMIN on a system role → SYSTEM_ROLE_PROTECTED, permissions not even looked up", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(SYSTEM_ROLE));
            const result = await lib.validatePermissionAssignment(ADMIN, ROLE_ID, [P1]);
            expect(result).toMatchObject({ valid: false, reason: "SYSTEM_ROLE_PROTECTED" });
            expect(query).toHaveBeenCalledTimes(1);
        });

        it("SUPER_ADMIN on a system role with active permissions → valid, no grant check", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(SYSTEM_ROLE))
                .mockResolvedValueOnce(rows({ id: P1, is_active: true }, { id: P2, is_active: true }));
            const result = await lib.validatePermissionAssignment(SUPER, ROLE_ID, [P1, P2, P1]);
            expect(result).toEqual({ valid: true, reason: null, invalidPermissions: [], inactivePermissions: [], unauthorizedPermissions: [] });
            expect(query).toHaveBeenCalledTimes(2);
            expect(allSql()).not.toMatch(/role_permission_grants/);
        });

        it("empty permission list → valid without a permission query", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE));
            const result = await lib.validatePermissionAssignment(ADMIN, ROLE_ID, []);
            expect(result).toMatchObject({ valid: true, reason: null });
            expect(query).toHaveBeenCalledTimes(1);
        });

        it("non-UUID permission id → INVALID_PERMISSION_ID", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE));
            const result = await lib.validatePermissionAssignment(SUPER, ROLE_ID, [P1, "not-a-uuid"]);
            expect(result).toMatchObject({ valid: false, reason: "INVALID_PERMISSION_ID", invalidPermissions: ["not-a-uuid"] });
        });

        it("unknown and inactive permissions are reported", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE))
                .mockResolvedValueOnce(rows({ id: P1, is_active: true }, { id: P2, is_active: false }));
            const result = await lib.validatePermissionAssignment(SUPER, ROLE_ID, [P1, P2, P3]);
            expect(result).toMatchObject({
                valid: false,
                reason: "ASSIGNMENT_POLICY_VIOLATION",
                invalidPermissions: [P3],
                inactivePermissions: [P2],
                unauthorizedPermissions: [],
            });
        });

        it("ADMIN: only permissions granted to its own role, grant query without organization filter", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE))
                .mockResolvedValueOnce(rows({ id: P1, is_active: true }, { id: P2, is_active: true }))
                .mockResolvedValueOnce(rows({ permission_id: P1 }));
            const result = await lib.validatePermissionAssignment(ADMIN, ROLE_ID, [P1, P2]);
            expect(result).toMatchObject({ valid: false, reason: "ASSIGNMENT_POLICY_VIOLATION", unauthorizedPermissions: [P2] });
            const [sql, params] = query.mock.calls[2];
            expect(String(sql).replace(/\s+/g, " ").trim()).toBe(
                "SELECT permission_id FROM rbac.role_permission_grants WHERE delegator_role_id = $1 AND permission_id = ANY($2::uuid[])",
            );
            expect(params).toEqual([ADMIN.roleId, [P1, P2]]);
        });

        it("a non-admin role that holds rbac.role_permissions.update is grant-limited like ADMIN", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE))
                .mockResolvedValueOnce(rows({ id: P1, is_active: true }))
                .mockResolvedValueOnce(rows());
            const result = await lib.validatePermissionAssignment(GUARD, ROLE_ID, [P1]);
            expect(result).toMatchObject({ valid: false, unauthorizedPermissions: [P1] });
            expect(query.mock.calls[2][1]).toEqual([GUARD.roleId, [P1]]);
        });

        it("ADMIN with every permission granted → valid", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE))
                .mockResolvedValueOnce(rows({ id: P1, is_active: true }))
                .mockResolvedValueOnce(rows({ permission_id: P1 }));
            const result = await lib.validatePermissionAssignment(ADMIN, ROLE_ID, [P1]);
            expect(result).toEqual({ valid: true, reason: null, invalidPermissions: [], inactivePermissions: [], unauthorizedPermissions: [] });
        });

        it("an unknown permission is reported as invalid, not also as unauthorized", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows(CUSTOM_ROLE))
                .mockResolvedValueOnce(rows())
                .mockResolvedValueOnce(rows());
            const result = await lib.validatePermissionAssignment(ADMIN, ROLE_ID, [P3]);
            expect(result).toMatchObject({ invalidPermissions: [P3], unauthorizedPermissions: [] });
        });
    });

    describe("audit", () => {
        it("inserts no organization_id", async () => {
            const lib = await load();
            query.mockResolvedValueOnce(rows());
            await lib.audit(ADMIN, "ROLE_UPDATED", "rbac.role", ROLE_ID, { a: 1 }, { a: 2 });
            const [sql, params] = query.mock.calls[0];
            expect(String(sql)).not.toMatch(/organization/i);
            expect(String(sql)).toMatch(/\(actor_id, action, entity_type, entity_id, old_values, new_values\)/);
            expect(params).toEqual([ADMIN.id, "ROLE_UPDATED", "rbac.role", ROLE_ID, '{"a":1}', '{"a":2}']);
        });
    });
});
