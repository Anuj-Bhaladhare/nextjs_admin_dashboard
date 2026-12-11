// Static check of every route under src/app/api/rbac (TASKS P5-08): each exported handler must start with
// requirePermission(<code>) before doing anything else, and every code must exist in the reference seed.
// A new RBAC route without a permission check fails here.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src/app/api/rbac");
const SEED = readFileSync(join(process.cwd(), "db/seeds/0001_reference_data.sql"), "utf8");

function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return routeFiles(path);
        return name === "route.ts" ? [path] : [];
    });
}

type Handler = { route: string; method: string; body: string };

function handlers(): Handler[] {
    return routeFiles(ROOT).flatMap((file) => {
        const source = readFileSync(file, "utf8");
        const starts = [...source.matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\b/g)];
        return starts.map((match, i) => ({
            route: relative(ROOT, file),
            method: match[1],
            body: source.slice(match.index, starts[i + 1]?.index ?? source.length),
        }));
    });
}

const ALL = handlers();

describe("rbac routes: requirePermission on every handler", () => {
    it("finds the RBAC handlers", () => {
        expect(ALL.length).toBeGreaterThanOrEqual(47);
    });

    it.each(ALL.map((h) => [`${h.method} ${h.route}`, h] as const))("%s", (_name, h) => {
        expect(h.body).not.toMatch(/requireActor|requireUser\(/);
        const tryBlock = h.body.slice(h.body.indexOf("try {") + 5);
        // CLAUDE.md §5: the permission check is the first statement — nothing (not even params parsing) before it.
        expect(tryBlock.trimStart()).toMatch(/^const auth = await requirePermission\(/);
        const call = tryBlock.match(/requirePermission\(([^;]*?)\);/)?.[1] ?? "";
        const codes = [...call.matchAll(/"([a-z_.]+)"/g)].map((m) => m[1]);
        expect(codes.length).toBeGreaterThan(0);
        for (const code of codes) {
            expect(code).toMatch(/^rbac\./);
            expect(SEED.includes(`'${code}'`), `${code} missing from db/seeds/0001_reference_data.sql`).toBe(true);
        }
        expect(tryBlock).toMatch(/if \("response" in auth\) return auth\.response;/);
    });
});
