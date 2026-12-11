#!/usr/bin/env node
// Capture API regression baseline (TASKS P0-08, docs/TESTING.md §3).
//
// Usage (dev server running):
//   node --env-file=.env.local scripts/capture-baseline.mjs
//   node --env-file=.env.local scripts/capture-baseline.mjs --out after-expand   (P3-03 regression run)
//
// Environment (see .env.example):
//   BASE_URL                                     default http://localhost:3000
//   TEST_SUPERADMIN_EMAIL / TEST_SUPERADMIN_PASSWORD
//   TEST_ADMIN_EMAIL      / TEST_ADMIN_PASSWORD
//   TEST_GUARD_EMAIL      / TEST_GUARD_PASSWORD
// A role whose email or password is not set is skipped. The "anonymous" role
// (no login) is always captured.
//
// Output: docs/testing/<out>/<role>/<endpoint>.json  (<out> defaults to "baseline"; a plain folder name)
//   { request: { method, path }, status, body }
// Tokens, secrets, session ids, timestamps and personal data are masked so the
// files are safe to commit and stable to diff. Node 20+, no dependencies.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 120_000; // first request per route compiles it in dev mode
const ACCESS_TOKEN_COOKIE = "access_token"; // src/lib/auth/cookie.ts

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outArgIndex = process.argv.indexOf("--out");
const OUT_NAME = outArgIndex === -1 ? "baseline" : process.argv[outArgIndex + 1];
if (!OUT_NAME || !/^[a-z0-9][a-z0-9_-]*$/.test(OUT_NAME)) {
    console.error("Usage: node scripts/capture-baseline.mjs [--out <folder-name>]");
    process.exit(2);
}
const OUT_DIR = path.join(ROOT, "docs", "testing", OUT_NAME);

const ROLES = [
    { role: "anonymous", emailVar: null, passwordVar: null },
    { role: "superadmin", emailVar: "TEST_SUPERADMIN_EMAIL", passwordVar: "TEST_SUPERADMIN_PASSWORD" },
    { role: "admin", emailVar: "TEST_ADMIN_EMAIL", passwordVar: "TEST_ADMIN_PASSWORD" },
    { role: "guard", emailVar: "TEST_GUARD_EMAIL", passwordVar: "TEST_GUARD_PASSWORD" },
];

// Endpoints from docs/TESTING.md §3. "organizations" is what the organization
// settings page calls today (organization-settings/hook.ts → LIST_ORGANIZATIONS);
// "organization-settings" is the per-organization settings API that P6 ports.
const STATIC_ENDPOINTS = [
    { name: "auth-me", path: "/api/auth/me" },
    { name: "rbac-roles", path: "/api/rbac/roles" },
    { name: "rbac-permissions", path: "/api/rbac/permissions" },
    { name: "rbac-modules", path: "/api/rbac/modules" },
    { name: "organizations", path: "/api/organizations" },
];

// ---------- masking ----------

const SECRET_KEY = /(token|jwt|secret|password|passwd|hash|cookie|authorization|api_?key)/i;
const SESSION_KEY = /^(session_?id|jti|sid)$/i;
const PII_KEY = /(email|mobile|phone)/i;
const TIME_KEY = /(_at|At|_time|Time|timestamp|Timestamp|expires|Expires|_date|Date)$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const JWT_LIKE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g;
const EMAIL_LIKE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function mask(value, key = "") {
    if (Array.isArray(value)) {
        return value.map((item) => mask(item));
    }
    if (value !== null && typeof value === "object") {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            out[k] = mask(v, k);
        }
        return out;
    }
    if (value === null || value === undefined) {
        return value;
    }
    if (SECRET_KEY.test(key)) {
        return "<masked:secret>";
    }
    if (SESSION_KEY.test(key)) {
        return "<masked:session-id>";
    }
    if (PII_KEY.test(key)) {
        return "<masked:pii>";
    }
    if (typeof value === "string") {
        if (TIME_KEY.test(key) || ISO_TIME.test(value)) {
            return "<masked:timestamp>";
        }
        return value.replace(JWT_LIKE, "<masked:jwt>").replace(EMAIL_LIKE, "<masked:email>");
    }
    if (typeof value === "number" && TIME_KEY.test(key)) {
        return "<masked:timestamp>";
    }
    return value;
}

// ---------- http ----------

async function call(method, urlPath, { cookie, json } = {}) {
    const headers = { accept: "application/json" };
    if (cookie) {
        headers.cookie = cookie;
    }
    if (json !== undefined) {
        headers["content-type"] = "application/json";
    }

    const response = await fetch(BASE_URL + urlPath, {
        method,
        headers,
        body: json === undefined ? undefined : JSON.stringify(json),
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const text = await response.text();
    let body;
    try {
        body = text.length ? JSON.parse(text) : null;
    } catch {
        body = {
            nonJsonBody: true,
            contentType: response.headers.get("content-type"),
            length: text.length,
        };
    }

    return { status: response.status, body, headers: response.headers };
}

function extractAccessCookie(headers) {
    const setCookies = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
    for (const line of setCookies) {
        const pair = line.split(";")[0];
        if (pair.startsWith(`${ACCESS_TOKEN_COOKIE}=`)) {
            return pair;
        }
    }
    return null;
}

async function save(role, name, method, urlPath, result) {
    const dir = path.join(OUT_DIR, role);
    await mkdir(dir, { recursive: true });
    const record = {
        request: { method, path: urlPath },
        status: result.status,
        body: mask(result.body),
    };
    await writeFile(path.join(dir, `${name}.json`), JSON.stringify(record, null, 2) + "\n");
    console.log(`  ${String(result.status).padEnd(4)} ${method} ${urlPath} -> ${role}/${name}.json`);
}

// ---------- main ----------

async function captureRole({ role, emailVar, passwordVar }) {
    let cookie = null;

    if (emailVar) {
        const email = process.env[emailVar];
        const password = process.env[passwordVar];
        if (!email || !password) {
            console.log(`- ${role}: skipped (${emailVar} / ${passwordVar} not set)`);
            return { role, captured: false, reason: "credentials not set" };
        }

        console.log(`- ${role}: logging in`);
        const login = await call("POST", "/api/auth/login", { json: { email, password } });
        await save(role, "login", "POST", "/api/auth/login", login);
        cookie = extractAccessCookie(login.headers);
        if (!cookie) {
            console.log(`  login did not return an ${ACCESS_TOKEN_COOKIE} cookie; capturing endpoints without it`);
        }
    } else {
        console.log(`- ${role}: no login`);
    }

    let organizationId = null;
    for (const endpoint of STATIC_ENDPOINTS) {
        const result = await call("GET", endpoint.path, { cookie });
        await save(role, endpoint.name, "GET", endpoint.path, result);
        if (endpoint.name === "auth-me") {
            organizationId = result.body?.data?.organization_id ?? null;
        }
    }

    // Per-organization settings, using the caller's own organization from /api/auth/me.
    if (organizationId) {
        const settingsPath = `/api/organizations/${encodeURIComponent(organizationId)}/settings`;
        const result = await call("GET", settingsPath, { cookie });
        await save(role, "organization-settings", "GET", "/api/organizations/{organizationId}/settings", result);
    } else {
        console.log("  organization-settings: skipped (no organization_id from /api/auth/me)");
    }

    return { role, captured: true, loggedIn: Boolean(cookie) };
}

async function main() {
    console.log(`Capturing baseline from ${BASE_URL} into ${path.relative(ROOT, OUT_DIR)}/`);

    const health = await call("GET", "/api/auth/me").catch((error) => ({ error }));
    if (health.error) {
        console.error(`Cannot reach ${BASE_URL}: ${health.error.message}. Is the dev server running?`);
        process.exit(1);
    }

    const results = [];
    for (const role of ROLES) {
        results.push(await captureRole(role));
    }

    console.log("\nSummary:");
    for (const result of results) {
        const state = result.captured ? (result.role === "anonymous" || result.loggedIn ? "captured" : "captured (login failed)") : `skipped: ${result.reason}`;
        console.log(`  ${result.role.padEnd(11)} ${state}`);
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
