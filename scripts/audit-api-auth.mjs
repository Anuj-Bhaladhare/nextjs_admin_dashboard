#!/usr/bin/env node
// API auth audit (TASKS P10-02). Lists every src/app/api/**/route.ts and checks that each exported
// HTTP handler starts with an auth check: requireUser / requirePermission / requireActor / requireRole
// (src/lib/auth/authorize.ts, src/app/api/rbac/_lib.ts, src/lib/auth/permissions.ts).
//
//   node scripts/audit-api-auth.mjs            report; exit 1 if any handler has no auth check
//   node scripts/audit-api-auth.mjs --json     machine-readable output
//
// Public routes (CLAUDE.md §5) are listed in PUBLIC below with the reason. Files without any exported
// handler are reported as "empty" (no endpoint is served, so no auth gap; they do break `next build`).
// Static text analysis only: comments are stripped, then each handler body (from its `export` to the
// next handler export) is searched. No dependency.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const API_DIR = join(ROOT, "src", "app", "api");

const AUTH_CALL = /\b(requireUser|requirePermission|requireActor|requireRole)\s*\(/;
// Session check that predates authorize.ts: getCurrentUser() + 401 (same source of truth, CLAUDE.md §7).
const SESSION_CALL = /\bgetCurrentUser\s*\(/;

// Route path (relative to src/app/api, without /route.ts) → reason it may be called without a login.
const PUBLIC = {
    "auth/login": "public by design: creates the session",
    "auth/register": "public by design (CLAUDE.md §5)",
    "auth/forgot-password": "public by design: user is logged out",
    "auth/reset-password": "public by design: authorized by the one-time reset token",
    "auth/verify-email": "public by design: authorized by the verification token",
    "auth/refresh": "public by design: authorized by the refresh token",
    "auth/logout": "must work with an expired/invalid cookie; verifies the token itself and only revokes that session",
    "health": "public by design: liveness probe",
};

const HANDLER = /export\s+(?:const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=|(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b)/g;

function findRoutes(dir) {
    const out = [];
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) out.push(...findRoutes(full));
        else if (name === "route.ts") out.push(full);
    }
    return out;
}

function stripComments(src) {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
}

function routeKey(file) {
    const rel = relative(API_DIR, file).split(sep).join("/");
    return rel === "route.ts" ? "" : rel.replace(/\/route\.ts$/, "");
}

const results = [];

for (const file of findRoutes(API_DIR).sort()) {
    const key = routeKey(file);
    const code = stripComments(readFileSync(file, "utf8"));
    const matches = [...code.matchAll(HANDLER)];

    if (matches.length === 0) {
        results.push({ route: `/api/${key}`.replace(/\/$/, ""), method: "-", verdict: "empty", note: "no exported handler (not served; blocks next build)" });
        continue;
    }

    matches.forEach((m, i) => {
        const method = m[1] || m[2];
        const body = code.slice(m.index, i + 1 < matches.length ? matches[i + 1].index : code.length);
        const firstAwait = body.match(/\bawait\s+([A-Za-z_$][\w$.]*)/);
        const route = `/api/${key}`.replace(/\/$/, "");
        let verdict;
        let note = "";

        if (AUTH_CALL.test(body)) {
            const fn = body.match(AUTH_CALL)[1];
            const authFirst = firstAwait && /^(requireUser|requirePermission|requireActor|requireRole)$/.test(firstAwait[1]);
            verdict = authFirst ? "ok" : "warn";
            note = authFirst ? fn : `${fn} is not the first await (first: ${firstAwait ? firstAwait[1] : "none"})`;
        } else if (SESSION_CALL.test(body)) {
            verdict = "ok";
            note = "getCurrentUser() session check (equivalent to requireUser)";
        } else if (key in PUBLIC) {
            verdict = "public";
            note = PUBLIC[key];
        } else {
            verdict = "FAIL";
            note = "no auth check";
        }
        results.push({ route, method, verdict, note });
    });
}

if (process.argv.includes("--json")) {
    console.log(JSON.stringify(results, null, 2));
} else {
    const width = Math.max(...results.map((r) => r.route.length));
    for (const r of results) {
        console.log(`${r.verdict.padEnd(6)} ${r.method.padEnd(6)} ${r.route.padEnd(width)}  ${r.note}`);
    }
    const count = (v) => results.filter((r) => r.verdict === v).length;
    console.log(
        `\n${results.length} entries: ${count("ok")} ok, ${count("public")} public, ${count("warn")} warn, ` +
        `${count("FAIL")} FAIL, ${count("empty")} empty route files`,
    );
}

process.exit(results.some((r) => r.verdict === "FAIL") ? 1 : 0);
