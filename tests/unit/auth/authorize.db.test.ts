// getEffectivePermissions() against a real PostgreSQL test database (TASKS P4-07).
// Runs only when AUTHZ_TEST_DATABASE_URL points at a migrated + seeded TEST database (docs/TESTING.md §1.1);
// otherwise the suite is skipped. Fixtures use unique codes and are deleted afterwards. Never use production.

import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const DB_URL = process.env.AUTHZ_TEST_DATABASE_URL?.trim();
const TAG = `zz_authz_${Date.now().toString(36)}`;

type Ids = Record<string, string>;

describe.skipIf(!DB_URL)("getEffectivePermissions (real SQL)", () => {
    const client = new pg.Client({ connectionString: DB_URL });
    const role: Ids = {};
    const perm: Ids = {};
    const mod: Ids = {};
    let getEffectivePermissions: (roleId: string) => Promise<ReadonlySet<string>>;

    async function insertModule(key: string, active: boolean) {
        const r = await client.query(
            "INSERT INTO rbac.modules (code, name, is_active) VALUES ($1, $1, $2) RETURNING id",
            [`${TAG}_${key}`.toUpperCase(), active],
        );
        mod[key] = r.rows[0].id;
    }

    async function insertPermission(key: string, moduleKey: string, active = true) {
        const r = await client.query(
            "INSERT INTO rbac.permissions (module_id, code, name, is_active) VALUES ($1, $2, $2, $3) RETURNING id",
            [mod[moduleKey], `${TAG}.${key}`, active],
        );
        perm[key] = r.rows[0].id;
    }

    async function insertRole(key: string, active = true) {
        const r = await client.query(
            "INSERT INTO rbac.roles (code, name, role_type, is_system, is_active) VALUES ($1, $1, 'CUSTOM', FALSE, $2) RETURNING id",
            [`${TAG}_${key}`.toUpperCase(), active],
        );
        role[key] = r.rows[0].id;
    }

    async function grantTo(roleKey: string, ...permKeys: string[]) {
        for (const p of permKeys) {
            await client.query("INSERT INTO rbac.role_permissions (role_id, permission_id) VALUES ($1, $2)", [role[roleKey], perm[p]]);
        }
    }

    async function inherit(childKey: string, parentKey: string) {
        await client.query("INSERT INTO rbac.role_inheritance (parent_role_id, child_role_id) VALUES ($1, $2)", [role[parentKey], role[childKey]]);
    }

    const codes = async (roleKey: string) =>
        [...(await getEffectivePermissions(role[roleKey]))].filter((c) => c.startsWith(TAG)).map((c) => c.slice(TAG.length + 1)).sort();

    beforeAll(async () => {
        await client.connect();
        await insertModule("active", true);
        await insertModule("inactive", false);
        await insertPermission("direct", "active");
        await insertPermission("from_parent", "active");
        await insertPermission("from_grandparent", "active");
        await insertPermission("inactive_permission", "active", false);
        await insertPermission("in_inactive_module", "inactive");
        await insertPermission("from_inactive_parent", "active");
        await insertPermission("unrelated", "active");
        await insertRole("child");
        await insertRole("parent");
        await insertRole("grandparent");
        await insertRole("inactive_parent", false);
        await insertRole("other");
        await grantTo("child", "direct", "inactive_permission", "in_inactive_module");
        await grantTo("parent", "from_parent");
        await grantTo("grandparent", "from_grandparent");
        await grantTo("inactive_parent", "from_inactive_parent");
        await grantTo("other", "unrelated");
        await inherit("child", "parent");
        await inherit("parent", "grandparent");
        await inherit("child", "inactive_parent");
        await inherit("grandparent", "child"); // cycle: child → parent → grandparent → child

        vi.stubEnv("DATABASE_URL", DB_URL!);
        vi.stubEnv("JWT_SECRET", "unit-test-only-secret-not-used-for-signing"); // jwt.ts (via session.ts) requires it at load
        vi.resetModules();
        ({ getEffectivePermissions } = await import("@/lib/auth/authorize"));
    });

    afterAll(async () => {
        const roleIds = Object.values(role);
        if (roleIds.length) {
            await client.query("DELETE FROM rbac.role_inheritance WHERE parent_role_id = ANY($1) OR child_role_id = ANY($1)", [roleIds]);
            await client.query("DELETE FROM rbac.roles WHERE id = ANY($1)", [roleIds]); // cascades role_permissions
        }
        await client.query("DELETE FROM rbac.permissions WHERE code LIKE $1", [`${TAG}.%`]);
        await client.query("DELETE FROM rbac.modules WHERE id = ANY($1)", [Object.values(mod)]);
        await client.end();
        const { getPostgresPool } = await import("@/lib/db/client");
        await getPostgresPool().end();
        vi.unstubAllEnvs();
    });

    it("direct permission is included; inactive permission and inactive module are excluded", async () => {
        const result = await codes("child");
        expect(result).toContain("direct");
        expect(result).not.toContain("inactive_permission");
        expect(result).not.toContain("in_inactive_module");
    });

    it("inherits from parent and grandparent, not from an inactive parent role or unrelated roles", async () => {
        expect(await codes("child")).toEqual(["direct", "from_grandparent", "from_parent"]);
    });

    it("is cycle-safe and inherits only upwards", async () => {
        // grandparent's parent is child (cycle), so grandparent also reaches child's and parent's permissions.
        expect(await codes("grandparent")).toEqual(["direct", "from_grandparent", "from_parent"]);
        expect(await codes("other")).toEqual(["unrelated"]);
    });

    it("an unknown role id has no permissions", async () => {
        expect((await getEffectivePermissions("00000000-0000-4000-8000-000000000000")).size).toBe(0);
    });
});
