#!/usr/bin/env node
// API smoke runner (docs/TESTING.md §1–2). Node 20 fetch, no dependencies.
//
//   npm run smoke                       all groups
//   npm run smoke -- --only S           only the given groups (comma list: S,A,R,C)
//   npm run smoke -- --list             list the case IDs and exit
//   npm run smoke -- --save-sessions <file>   log in every configured role and save the session cookies
//                                       (file mode 0600) — run BEFORE a session cut-over, then A-06 checks them
//
// Runs against a running app (BASE_URL, default http://localhost:3000). Environment: the real
// environment, then .env.test if it exists (see .env.test.example). Credentials are optional per case:
// a case whose accounts are not configured is SKIPPED with the reason, never failed.
//   TEST_SUPERADMIN_* TEST_ADMIN_* TEST_GUARD_*        logins (EMAIL / PASSWORD)
//   TEST_INACTIVE_EMAIL                                 a non-ACTIVE account (S-05)
//   TEST_LOCKOUT_EMAIL / TEST_LOCKOUT_PASSWORD          an ACTIVE account S-06 may lock (15 min)
//   SMOKE_ALLOW_DEVICE_COMMANDS=1                       let S-03 send a real MQTT command (hardware!)
//   SMOKE_LOCKOUT_ATTEMPTS                              default 5 (MAX_FAILED_LOGIN_ATTEMPTS)
//   SMOKE_OLD_SESSIONS_FILE                             file written by --save-sessions (A-06)
// Exit code: 0 when nothing failed, 1 when any case failed, 2 on usage errors.
// Passwords and tokens are never printed.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util"; // JSONB reorders object keys: compare values, not strings

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIMEOUT_MS = 120_000; // first request per route compiles it in dev mode

// ---------------------------------------------------------------- environment
function loadEnvFile(file) {
    if (!existsSync(file)) return false;
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
        const match = raw.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!match) continue;
        let value = match[2].trim();
        if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
    return true;
}
const envTestLoaded = loadEnvFile(path.join(ROOT, ".env.test"));
const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

function account(prefix) {
    const email = process.env[`${prefix}_EMAIL`]?.trim();
    const password = process.env[`${prefix}_PASSWORD`];
    return email && password ? { email, password } : null;
}

// ---------------------------------------------------------------- http helpers
async function request(method, urlPath, { body, cookie, headers = {} } = {}) {
    const response = await fetch(BASE_URL + urlPath, {
        method,
        redirect: "manual",
        headers: {
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
            ...headers,
        },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await response.text();
    return { status: response.status, location: response.headers.get("location"), text, setCookie: response.headers.getSetCookie?.() ?? [] };
}

async function login(email, password) {
    const res = await request("POST", "/api/auth/login", { body: { email, password } });
    const cookie = res.setCookie.map((c) => c.split(";")[0]).find((c) => c.startsWith("access_token="));
    return { ...res, cookie };
}

function sidebarAppPaths() {
    const source = readFileSync(path.join(ROOT, "src/layout/app-layout/sidebar/data.tsx"), "utf8");
    const start = source.indexOf("export const operationsItems");
    const end = source.indexOf("export const navItems");
    if (start === -1 || end === -1 || end < start) {
        throw new Error("sidebar/data.tsx layout changed (operationsItems … navItems not found)");
    }
    return [...new Set([...source.slice(start, end).matchAll(/path:\s*"(\/[^"]*)"/g)].map((m) => m[1]))];
}

function jwtClaims(cookie) {
    const token = cookie?.slice("access_token=".length) ?? "";
    const part = token.split(".")[1];
    return part ? JSON.parse(Buffer.from(part, "base64url").toString("utf8")) : null;
}

function findOrganizationKeys(value, prefix = "") {
    if (!value || typeof value !== "object") return [];
    return Object.entries(value).flatMap(([key, child]) => [
        ...(key.toLowerCase().includes("organization") ? [prefix + key] : []),
        ...findOrganizationKeys(child, `${prefix}${key}.`),
    ]);
}

async function me(cookie) {
    const res = await request("GET", "/api/auth/me", { cookie });
    let json = null;
    try {
        json = JSON.parse(res.text);
    } catch {
        // not JSON
    }
    return { ...res, json };
}

// ---------------------------------------------------------------- case helpers
class Skip extends Error {}
const skip = (reason) => {
    throw new Skip(reason);
};
function check(failures, condition, message) {
    if (!condition) failures.push(message);
}

// ---------------------------------------------------------------- RBAC helpers (R-xx)
// R-12 also reads audit.audit_logs through DATABASE_URL (the same test database the app uses); read-only.
const ZERO_UUID = "00000000-0000-4000-8000-000000000000";
const RUN_ID = Date.now().toString(36).toUpperCase();
const sessionCache = new Map();
let guardChecked = 0;

function jsonOf(res) {
    try {
        return JSON.parse(res.text);
    } catch {
        return null;
    }
}

async function sessionFor(prefix) {
    if (sessionCache.has(prefix)) return sessionCache.get(prefix);
    const a = account(prefix);
    const cookie = a ? (await login(a.email, a.password)).cookie ?? null : null;
    sessionCache.set(prefix, cookie);
    return cookie;
}

// Every seeded role with a test account (C-01: everyone logged in may read the company profile).
const COMPANY_ROLES = [
    ["SUPER_ADMIN", "TEST_SUPERADMIN"],
    ["ADMIN", "TEST_ADMIN"],
    ["SUPERVISOR", "TEST_SUPERVISOR"],
    ["GUARD", "TEST_GUARD"],
    ["DATA_ENTRY", "TEST_DATA_ENTRY"],
];

// Runs fn(client) against DATABASE_URL (the database the app under test uses) for read-only checks;
// returns null without DATABASE_URL so the case can say what it did not verify.
async function withDb(fn) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) return null;
    const { default: pg } = await import("pg");
    const db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    try {
        return await fn(db);
    } finally {
        await db.end();
    }
}

// SUPER_ADMIN and ADMIN sessions that are configured; skips the case when there is neither.
async function rbacActors() {
    const actors = [];
    for (const [label, prefix] of [["SUPER_ADMIN", "TEST_SUPERADMIN"], ["ADMIN", "TEST_ADMIN"]]) {
        const cookie = await sessionFor(prefix);
        if (cookie) actors.push({ label, cookie });
    }
    if (actors.length === 0) skip("needs TEST_SUPERADMIN_* and/or TEST_ADMIN_* (login must succeed)");
    return actors;
}

async function roleIdsByCode(cookie) {
    const rows = jsonOf(await request("GET", "/api/rbac/roles?limit=100", { cookie }))?.data ?? [];
    return Object.fromEntries(rows.map((role) => [role.code, role]));
}

async function guardDenied(f, method, urlPath, body) {
    const cookie = await sessionFor("TEST_GUARD");
    if (!cookie) return;
    const res = await request(method, urlPath, { cookie, body });
    check(f, res.status === 403, `GUARD: ${method} ${urlPath} → ${res.status} (want 403)`);
    guardChecked += 1;
}

// Custom fixture roles for one case and actor; cleanup() deletes them, or deactivates a role the API cannot
// delete (a removed delegation is only deactivated, and its row still counts as a dependency).
async function fixtureRoles(cookie, tag, count) {
    const ids = [];
    for (let i = 0; i < count; i += 1) {
        const res = await request("POST", "/api/rbac/roles", { cookie, body: { name: `Smoke ${tag} ${i} ${RUN_ID}`, code: `SMOKE_${tag}_${i}_${RUN_ID}` } });
        const id = jsonOf(res)?.data?.id;
        if (!id) throw new Error(`fixture role ${tag} ${i}: ${res.status} ${jsonOf(res)?.message ?? ""}`);
        ids.push(id);
    }
    return {
        ids,
        async cleanup() {
            let kept = 0;
            for (const id of ids) {
                const del = await request("DELETE", `/api/rbac/roles/${id}`, { cookie });
                if (del.status !== 200) {
                    await request("PATCH", `/api/rbac/roles/${id}/status`, { cookie, body: { isActive: false } });
                    kept += 1;
                }
            }
            return kept;
        },
    };
}

// SUPER_ADMIN does the writes (delegation, grant and inheritance writes are system-level codes); ADMIN is
// checked read-only when configured.
async function rbacWriters() {
    const superAdmin = await sessionFor("TEST_SUPERADMIN");
    if (!superAdmin) skip("needs TEST_SUPERADMIN_* (these writes are SUPER_ADMIN-only system-level codes)");
    const admin = await sessionFor("TEST_ADMIN");
    return { superAdmin: { label: "SUPER_ADMIN", cookie: superAdmin }, admin: admin ? { label: "ADMIN", cookie: admin } : null };
}

// Every exported handler under src/app/api/rbac, with [param] segments replaced by a well-formed unknown id.
function rbacHandlers() {
    const root = path.join(ROOT, "src/app/api/rbac");
    const out = [];
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const full = path.join(dir, name);
            if (statSync(full).isDirectory()) walk(full);
            else if (name === "route.ts") {
                const url = "/api/rbac/" + path.relative(root, dir).split(path.sep).filter(Boolean).map((seg) => (seg.startsWith("[") ? ZERO_UUID : seg)).join("/");
                for (const m of readFileSync(full, "utf8").matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\b/g)) out.push({ method: m[1], url: url.replace(/\/$/, "") });
            }
        }
    };
    walk(root);
    return out;
}

async function anyActivePermission(cookie) {
    const rows = jsonOf(await request("GET", "/api/rbac/permissions?limit=100&isActive=true", { cookie }))?.data ?? [];
    const permission = rows.find((row) => row.is_active !== false);
    if (!permission) skip("no active permission found (run npm run db:seed)");
    return permission;
}

function guardNote() {
    const note = guardChecked > 0 ? "; GUARD 403" : "; GUARD not checked (TEST_GUARD_* not set)";
    guardChecked = 0;
    return note;
}

// ---------------------------------------------------------------- cases (IDs from docs/TESTING.md §2)
const CASES = [
    {
        id: "S-01",
        title: "Logged out: every sidebar app URL → 307 /login?callbackUrl=<path>",
        async run(f) {
            const paths = sidebarAppPaths();
            for (const p of paths) {
                const res = await request("GET", p);
                const location = res.location ? new URL(res.location, BASE_URL) : null;
                const ok = res.status === 307 && location?.pathname === "/login" && location.searchParams.get("callbackUrl") === p;
                check(f, ok, `${p} → ${res.status} ${res.location ?? ""}`);
            }
            return `${paths.length - f.length}/${paths.length} paths redirect`;
        },
    },
    {
        id: "S-02",
        title: "Logged out: public pages → 200, no redirect loop",
        async run(f) {
            const pages = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/reset-password?token=x", "/verify-email?token=x"];
            for (const p of pages) {
                const res = await request("GET", p);
                check(f, res.status === 200, `${p} → ${res.status} ${res.location ?? ""}`);
            }
            return `${pages.length - f.length}/${pages.length} pages 200`;
        },
    },
    {
        id: "S-03",
        title: "POST /api/led: logged out 401; role without gate.control 403; authorized 200",
        async run(f) {
            const notes = [];
            const anon = await request("POST", "/api/led", { body: { command: "OFF" } });
            check(f, anon.status === 401, `logged out → ${anon.status} (want 401)`);
            const forged = await request("POST", "/api/led", { body: { command: "OFF" }, cookie: "access_token=forged.token.value" });
            check(f, forged.status === 401, `forged cookie → ${forged.status} (want 401)`);

            // P5-08: /api/led requires gate.control. The seed gives it to GUARD and SUPERVISOR (they operate gates),
            // not to DATA_ENTRY_OPERATOR — that role is the "forbidden" case.
            const clerk = account("TEST_DATA_ENTRY");
            if (clerk) {
                const g = await login(clerk.email, clerk.password);
                check(f, g.status === 200 && g.cookie, `data-entry login → ${g.status}`);
                if (g.cookie) {
                    const res = await request("POST", "/api/led", { body: { command: "OFF" }, cookie: g.cookie });
                    check(f, res.status === 403, `data-entry (no gate.control) → ${res.status} (want 403)`);
                }
            } else {
                notes.push("forbidden-role part skipped (TEST_DATA_ENTRY_* not set)");
            }

            const admin = account("TEST_SUPERADMIN") ?? account("TEST_ADMIN");
            if (!admin) {
                notes.push("authorized part skipped (TEST_SUPERADMIN_*/TEST_ADMIN_* not set)");
            } else {
                const a = await login(admin.email, admin.password);
                check(f, a.status === 200 && a.cookie, `admin login → ${a.status}`);
                if (a.cookie) {
                    const bad = await request("POST", "/api/led", { body: { command: "BLINK" }, cookie: a.cookie });
                    check(f, bad.status === 400, `invalid command → ${bad.status} (want 400)`);
                    if (process.env.SMOKE_ALLOW_DEVICE_COMMANDS === "1") {
                        const ok = await request("POST", "/api/led", { body: { command: "OFF" }, cookie: a.cookie });
                        check(f, ok.status === 200, `authorized OFF → ${ok.status} (want 200; 503 = broker unreachable)`);
                        notes.push("audit row: verify DEVICE_COMMAND_SENT in audit.audit_logs (not visible over HTTP)");
                    } else {
                        notes.push("real command skipped (set SMOKE_ALLOW_DEVICE_COMMANDS=1 — sends MQTT to hardware)");
                    }
                }
            }
            return notes.join("; ") || "all parts run";
        },
    },
    {
        id: "S-04",
        title: "Login: unknown email vs wrong password → identical status and body",
        async run(f) {
            const known = account("TEST_GUARD") ?? account("TEST_ADMIN") ?? account("TEST_SUPERADMIN");
            if (!known) skip("needs one TEST_<ROLE>_EMAIL/PASSWORD for an existing account");
            const unknown = await login(`smoke-unknown-${Date.now()}@example.test`, "Wrong-password-1");
            const wrong = await login(known.email, `${known.password}-wrong`);
            check(f, unknown.status === 401, `unknown email → ${unknown.status} (want 401)`);
            check(f, wrong.status === unknown.status && wrong.text === unknown.text, `wrong password → ${wrong.status} ${wrong.text.slice(0, 80)} differs from unknown email → ${unknown.status} ${unknown.text.slice(0, 80)}`);
            const upper = await login(`SMOKE-UNKNOWN-${Date.now()}@EXAMPLE.TEST`, "Wrong-password-1");
            check(f, upper.text === unknown.text, "upper-case unknown email gives a different body");
            return `status ${unknown.status}, bodies identical`;
        },
    },
    {
        id: "S-05",
        title: "Login: inactive user + wrong password → same generic error",
        async run(f) {
            const email = process.env.TEST_INACTIVE_EMAIL?.trim();
            if (!email) skip("needs TEST_INACTIVE_EMAIL (a non-ACTIVE account)");
            const unknown = await login(`smoke-unknown-${Date.now()}@example.test`, "Wrong-password-1");
            const inactive = await login(email, "Wrong-password-1");
            check(f, inactive.status === unknown.status && inactive.text === unknown.text, `inactive → ${inactive.status} ${inactive.text.slice(0, 80)} (want same as unknown email)`);
            return `status ${inactive.status}, body identical to unknown email`;
        },
    },
    {
        id: "S-06",
        title: "N failed logins → locked; correct password during lock still rejected",
        async run(f) {
            const victim = account("TEST_LOCKOUT");
            if (!victim) skip("needs TEST_LOCKOUT_EMAIL/PASSWORD (account is locked for 15 min afterwards)");
            const attempts = Number(process.env.SMOKE_LOCKOUT_ATTEMPTS || 5);
            const unknown = await login(`smoke-unknown-${Date.now()}@example.test`, "Wrong-password-1");
            for (let i = 1; i <= attempts; i += 1) {
                const res = await login(victim.email, `wrong-${i}-${Date.now()}`);
                check(f, res.status === 401 && res.text === unknown.text, `wrong attempt ${i} → ${res.status} (want generic 401)`);
            }
            const correct = await login(victim.email, victim.password);
            check(f, correct.status === 401 && correct.text === unknown.text && !correct.cookie, `correct password during lock → ${correct.status} (want generic 401, no cookie)`);
            return `${attempts} wrong attempts, then correct password rejected`;
        },
    },
    {
        id: "A-01",
        title: "SUPER_ADMIN whose role/assignment has no organization logs in",
        async run(f) {
            // Precondition: TEST_SUPERADMIN is a seeded user with the SUPER_ADMIN role.
            const sa = account("TEST_SUPERADMIN");
            if (!sa) skip("needs TEST_SUPERADMIN_EMAIL/PASSWORD (a user with the global SUPER_ADMIN role)");
            const res = await login(sa.email, sa.password);
            check(f, res.status === 200 && res.cookie, `login → ${res.status}`);
            if (!res.cookie) return "";
            const profile = await me(res.cookie);
            check(f, profile.status === 200, `/api/auth/me → ${profile.status}`);
            check(f, profile.json?.user?.role === "SUPER_ADMIN", `/api/auth/me role = ${profile.json?.user?.role} (want code SUPER_ADMIN)`);
            const page = await request("GET", "/role-permission-management/roles", { cookie: res.cookie });
            check(f, page.status === 200, `admin page /role-permission-management/roles → ${page.status} (want 200 via requireRole codes)`);
            return "login 200, session valid, role SUPER_ADMIN, admin page 200";
        },
    },
    {
        id: "A-02",
        title: "ADMIN and GUARD log in; JWT has no organization claim; userRole = role code",
        async run(f) {
            const users = [["ADMIN", account("TEST_ADMIN")], ["GUARD", account("TEST_GUARD")]].filter(([, a]) => a);
            if (users.length === 0) skip("needs TEST_ADMIN_* and/or TEST_GUARD_*");
            for (const [code, a] of users) {
                const res = await login(a.email, a.password);
                check(f, res.status === 200 && res.cookie, `${code} login → ${res.status}`);
                const claims = jwtClaims(res.cookie);
                if (!claims) continue;
                const orgKeys = findOrganizationKeys(claims);
                check(f, orgKeys.length === 0, `${code} JWT has organization claims: ${orgKeys.join(", ")}`);
                check(f, claims.userRole === code, `${code} JWT userRole = ${claims.userRole} (want ${code})`);
                const profile = await me(res.cookie);
                check(f, profile.status === 200, `${code} /api/auth/me → ${profile.status}`);
            }
            const guard = account("TEST_GUARD");
            let guardRedirect = "not checked";
            if (guard) {
                const g = await login(guard.email, guard.password);
                const page = await request("GET", "/role-permission-management/roles", { cookie: g.cookie });
                // requireRole() redirects from a layout. With streaming (Cache Components) Next.js may send it as a
                // 200 page carrying NEXT_REDIRECT …;/dashboard;307 + meta refresh instead of an HTTP 307. Both deny access.
                const httpRedirect = page.status === 307 && (page.location ?? "").includes("/dashboard");
                const streamedRedirect = page.status === 200 && page.text.includes("NEXT_REDIRECT;replace;/dashboard;");
                check(f, httpRedirect || streamedRedirect, `GUARD on admin page → ${page.status} ${page.location ?? ""} without a redirect to /dashboard`);
                guardRedirect = httpRedirect ? "HTTP 307" : streamedRedirect ? "streamed NEXT_REDIRECT" : "none";
            }
            return `${users.map(([c]) => c).join(" + ")} checked${users.length < 2 ? " (one role not configured)" : ""}; GUARD on admin page → /dashboard (${guardRedirect})`;
        },
    },
    {
        id: "A-03",
        title: "GET /api/auth/me: no organization field; company.name present",
        async run(f) {
            const a = account("TEST_SUPERADMIN") ?? account("TEST_ADMIN") ?? account("TEST_GUARD");
            if (!a) skip("needs one TEST_<ROLE>_EMAIL/PASSWORD");
            const res = await login(a.email, a.password);
            if (!res.cookie) {
                f.push(`login → ${res.status}`);
                return "";
            }
            const profile = await me(res.cookie);
            check(f, profile.status === 200, `/api/auth/me → ${profile.status}`);
            const orgKeys = findOrganizationKeys(profile.json);
            check(f, orgKeys.length === 0, `organization fields in /api/auth/me: ${orgKeys.join(", ")}`);
            check(f, typeof profile.json?.company?.name === "string" && profile.json.company.name.length > 0, `company.name = ${JSON.stringify(profile.json?.company)}`);
            check(f, typeof profile.json?.user?.role_name === "string", "user.role_name missing");
            check(f, !("password_hash" in (profile.json?.user ?? {})), "password_hash exposed");
            return `company "${profile.json?.company?.name ?? "?"}", role ${profile.json?.user?.role}`;
        },
    },
    {
        id: "A-04",
        title: "Register → verify email → login",
        async run(f) {
            // The flow needs the verification token from the email; only the HTTP-visible parts are automated.
            const probe = await request("POST", "/api/auth/register", { body: {} });
            if (probe.status === 404 || probe.status === 405) {
                skip(`POST /api/auth/register → ${probe.status}: the app has no register API (src/app/api/auth/register/route.ts and verify-email/route.ts are empty) — needs its own task`);
            }
            const email = `smoke-register-${Date.now()}@example.test`;
            const password = `Smoke-${Date.now()}-pw`;
            const reg = await request("POST", "/api/auth/register", { body: { first_name: "Smoke", last_name: "Test", email, password, confirm_password: password } });
            check(f, reg.status === 200 || reg.status === 201, `register → ${reg.status} ${reg.text.slice(0, 120)}`);
            const early = await login(email, password);
            check(f, early.status !== 200, `login before email verification → ${early.status} (must not be 200)`);
            skip(`register ${reg.status}; login before verification ${early.status}; verification step needs the emailed token (manual)`);
        },
    },
    {
        id: "A-05",
        title: "requirePermission: revoked session denied (permission rules: unit tests)",
        async run(f) {
            // Direct / inherited / inactive-permission / inactive-module rules of requirePermission() are proved by
            // tests/unit/auth/authorize.test.ts + authorize.db.test.ts (real SQL). No HTTP route calls
            // requirePermission() until P5-08, so over HTTP only the session part is observable here.
            const a = account("TEST_SUPERADMIN") ?? account("TEST_ADMIN");
            if (!a) skip("needs TEST_SUPERADMIN_* or TEST_ADMIN_* (an account /api/rbac accepts)");
            const res = await login(a.email, a.password);
            check(f, res.status === 200 && res.cookie, `login → ${res.status}`);
            if (!res.cookie) return "";
            const before = await request("GET", "/api/rbac/permissions", { cookie: res.cookie });
            check(f, before.status === 200, `/api/rbac/permissions before logout → ${before.status} (want 200)`);
            const out = await request("POST", "/api/auth/logout", { cookie: res.cookie });
            check(f, out.status === 200, `logout → ${out.status}`);
            const meAfter = await request("GET", "/api/auth/me", { cookie: res.cookie });
            check(f, meAfter.status === 401, `/api/auth/me with revoked session cookie → ${meAfter.status} (want 401)`);
            const rbacAfter = await request("GET", "/api/rbac/permissions", { cookie: res.cookie });
            check(f, rbacAfter.status === 401, `/api/rbac/permissions with revoked session cookie → ${rbacAfter.status} (want 401)`);
            const pageAfter = await request("GET", "/dashboard", { cookie: res.cookie });
            const pageRedirect = pageAfter.status === 307 || (pageAfter.status === 200 && pageAfter.text.includes("NEXT_REDIRECT;replace;/login"));
            return `revoked session: api 401/401; /dashboard → ${pageAfter.status}${pageRedirect ? " (redirect to login)" : " (proxy checks the JWT signature only — session revocation is enforced by the API and requireUser)"}`;
        },
    },
    {
        id: "A-06",
        title: "Pre-cut-over cookie → logged out; fresh login works for every role",
        async run(f) {
            const file = process.env.SMOKE_OLD_SESSIONS_FILE?.trim();
            if (!file || !existsSync(file)) {
                skip("needs SMOKE_OLD_SESSIONS_FILE from `--save-sessions <file>` run before the cut-over (P4-08)");
            }
            const saved = JSON.parse(readFileSync(file, "utf8"));
            const roles = Object.keys(saved.cookies ?? {});
            if (roles.length === 0) skip("the sessions file has no cookies");
            for (const role of roles) {
                const cookie = saved.cookies[role];
                const meOld = await request("GET", "/api/auth/me", { cookie });
                check(f, meOld.status === 401, `${role}: old cookie /api/auth/me → ${meOld.status} (want 401)`);
                const rbacOld = await request("GET", "/api/rbac/permissions", { cookie });
                check(f, rbacOld.status === 401, `${role}: old cookie /api/rbac/permissions → ${rbacOld.status} (want 401)`);
                const page = await request("GET", "/dashboard", { cookie });
                const toLogin = page.status === 307 || (page.status === 200 && page.text.includes("NEXT_REDIRECT;replace;/login"));
                check(f, toLogin, `${role}: old cookie /dashboard → ${page.status} without a redirect to /login`);
            }
            const fresh = [];
            for (const [role, prefix] of ROLE_ACCOUNTS) {
                const a = account(prefix);
                if (!a) continue;
                const res = await login(a.email, a.password);
                const profile = res.cookie ? await me(res.cookie) : null;
                check(f, res.status === 200 && profile?.status === 200, `${role}: fresh login → ${res.status}, /api/auth/me → ${profile?.status}`);
                fresh.push(role);
            }
            return `old cookies checked: ${roles.join(", ")} (saved ${saved.savedAt}); fresh logins checked: ${fresh.join(", ")}`;
        },
    },
    {
        id: "R-01",
        title: "GET /api/rbac/roles: no organization filter/fields; SUPER_ADMIN and ADMIN see every role; GUARD 403",
        async run(f) {
            const actors = await rbacActors();
            for (const { label, cookie } of actors) {
                const res = await request("GET", "/api/rbac/roles?limit=100", { cookie });
                const body = jsonOf(res);
                check(f, res.status === 200, `${label}: list → ${res.status}`);
                const rows = body?.data ?? [];
                const orgKeys = findOrganizationKeys(rows);
                check(f, orgKeys.length === 0, `${label}: organization fields in roles: ${orgKeys.slice(0, 3).join(", ")}`);
                const codes = rows.map((role) => role.code);
                check(f, codes.includes("SUPER_ADMIN") && codes.includes("ADMIN"), `${label}: system roles not listed (ARCHITECTURE.md §9)`);
                check(f, body?.pagination?.total === rows.length || rows.length === 100, `${label}: total ${body?.pagination?.total} vs ${rows.length} rows`);
                const legacy = await request("GET", `/api/rbac/roles?limit=100&organizationId=${ZERO_UUID}&scope=GLOBAL`, { cookie });
                check(f, legacy.status === 200 && jsonOf(legacy)?.pagination?.total === body?.pagination?.total,
                    `${label}: legacy organizationId/scope params changed the result (${legacy.status}, total ${jsonOf(legacy)?.pagination?.total})`);
            }
            const totals = new Set();
            for (const { cookie } of actors) totals.add(jsonOf(await request("GET", "/api/rbac/roles?limit=1", { cookie }))?.pagination?.total);
            check(f, totals.size === 1, `SUPER_ADMIN and ADMIN see different role counts: ${[...totals].join(" vs ")}`);
            await guardDenied(f, "GET", "/api/rbac/roles");
            return `${actors.map((a) => a.label).join(" + ")}: 200, ${[...totals][0]} roles, no organization fields${guardNote()}`;
        },
    },
    {
        id: "R-02",
        title: "POST /api/rbac/roles: create custom role (no organization); duplicate code → 409; reserved code → 403",
        async run(f) {
            const actors = await rbacActors();
            const made = [];
            try {
                for (const { label, cookie } of actors) {
                    const code = `SMOKE_R02_${label}_${RUN_ID}`;
                    const res = await request("POST", "/api/rbac/roles", { cookie, body: { name: `Smoke R-02 ${label} ${RUN_ID}`, code, organizationId: ZERO_UUID } });
                    const role = jsonOf(res)?.data;
                    if (role?.id) made.push({ id: role.id, cookie });
                    check(f, res.status === 201, `${label}: create → ${res.status} ${jsonOf(res)?.message ?? ""}`);
                    check(f, role?.code === code && role?.role_type === "CUSTOM" && role?.is_system === false, `${label}: created role ${JSON.stringify(role)}`);
                    check(f, findOrganizationKeys(role ?? {}).length === 0, `${label}: organization field in created role`);
                    const dup = await request("POST", "/api/rbac/roles", { cookie, body: { name: "duplicate", code } });
                    if (jsonOf(dup)?.data?.id) made.push({ id: jsonOf(dup).data.id, cookie });
                    check(f, dup.status === 409, `${label}: duplicate code → ${dup.status} (want 409)`);
                    const reserved = await request("POST", "/api/rbac/roles", { cookie, body: { name: "x", code: "ADMIN" } });
                    check(f, reserved.status === 403, `${label}: code ADMIN → ${reserved.status} (want 403)`);
                    const bad = await request("POST", "/api/rbac/roles", { cookie, body: "{not json" });
                    check(f, bad.status === 400, `${label}: invalid JSON → ${bad.status} (want 400)`);
                }
                await guardDenied(f, "POST", "/api/rbac/roles", { name: "guard role", code: `SMOKE_R02_GUARD_${RUN_ID}` });
            } finally {
                for (const role of made) await request("DELETE", `/api/rbac/roles/${role.id}`, { cookie: role.cookie });
            }
            return `${actors.map((a) => a.label).join(" + ")}: 201 / 409 / 403 / 400; ${made.length} test role(s) removed${guardNote()}`;
        },
    },
    {
        id: "R-03",
        title: "Update / deactivate / delete a custom role; ADMIN on a system role → 403",
        async run(f) {
            const actors = await rbacActors();
            const leftovers = [];
            try {
                for (const { label, cookie } of actors) {
                    const created = jsonOf(await request("POST", "/api/rbac/roles", { cookie, body: { name: `Smoke R-03 ${label} ${RUN_ID}`, code: `SMOKE_R03_${label}_${RUN_ID}` } }))?.data;
                    if (!created?.id) {
                        f.push(`${label}: could not create the test role`);
                        continue;
                    }
                    leftovers.push({ id: created.id, cookie });
                    const patch = await request("PATCH", `/api/rbac/roles/${created.id}`, { cookie, body: { name: `Smoke R-03 ${label} renamed`, description: "smoke" } });
                    check(f, patch.status === 200 && jsonOf(patch)?.data?.name === `Smoke R-03 ${label} renamed`, `${label}: PATCH custom role → ${patch.status}`);
                    check(f, findOrganizationKeys(jsonOf(patch)?.data ?? {}).length === 0, `${label}: organization field in PATCH response`);
                    const unknown = await request("PATCH", `/api/rbac/roles/${created.id}`, { cookie, body: { organizationId: ZERO_UUID } });
                    check(f, unknown.status === 400, `${label}: PATCH organizationId → ${unknown.status} (want 400 unknown field)`);
                    const off = await request("PATCH", `/api/rbac/roles/${created.id}/status`, { cookie, body: { isActive: false } });
                    check(f, off.status === 200, `${label}: deactivate → ${off.status}`);
                    const detail = await request("GET", `/api/rbac/roles/${created.id}`, { cookie });
                    check(f, detail.status === 200 && jsonOf(detail)?.data?.is_active === false, `${label}: role detail after deactivate → ${detail.status} is_active=${jsonOf(detail)?.data?.is_active}`);
                    check(f, findOrganizationKeys(jsonOf(detail)?.data ?? {}).length === 0, `${label}: organization field in role detail`);
                    const del = await request("DELETE", `/api/rbac/roles/${created.id}`, { cookie });
                    check(f, del.status === 200, `${label}: DELETE custom role (no organization) → ${del.status} ${jsonOf(del)?.message ?? ""}`);
                    if (del.status === 200) leftovers.pop();
                }
                const systemRoles = await roleIdsByCode(actors[0].cookie);
                const admin = actors.find((a) => a.label === "ADMIN");
                const superAdmin = actors.find((a) => a.label === "SUPER_ADMIN");
                for (const code of ["SUPER_ADMIN", "ADMIN"]) {
                    const role = systemRoles[code];
                    if (!role) {
                        f.push(`system role ${code} not found`);
                        continue;
                    }
                    if (admin) {
                        const edit = await request("PATCH", `/api/rbac/roles/${role.id}`, { cookie: admin.cookie, body: { name: role.name } });
                        check(f, edit.status === 403, `ADMIN: PATCH system role ${code} → ${edit.status} (want 403)`);
                        const status = await request("PATCH", `/api/rbac/roles/${role.id}/status`, { cookie: admin.cookie, body: { isActive: true } });
                        check(f, status.status === 403, `ADMIN: status of system role ${code} → ${status.status} (want 403)`);
                    }
                    if (superAdmin) {
                        const same = await request("PATCH", `/api/rbac/roles/${role.id}`, { cookie: superAdmin.cookie, body: { name: role.name, description: role.description } });
                        check(f, same.status === 200, `SUPER_ADMIN: no-op PATCH of system role ${code} → ${same.status} (want 200)`);
                    }
                    const anyCookie = (superAdmin ?? admin).cookie;
                    const del = await request("DELETE", `/api/rbac/roles/${role.id}`, { cookie: anyCookie });
                    check(f, del.status === 409, `DELETE system role ${code} → ${del.status} (want 409)`);
                }
                const target = systemRoles.ADMIN?.id ?? ZERO_UUID;
                await guardDenied(f, "PATCH", `/api/rbac/roles/${target}`, { name: "x" });
            } finally {
                for (const role of leftovers) await request("DELETE", `/api/rbac/roles/${role.id}`, { cookie: role.cookie });
            }
            return `${actors.map((a) => a.label).join(" + ")}: custom role PATCH/deactivate/DELETE 200; ADMIN on system role 403; system DELETE 409${guardNote()}`;
        },
    },
    {
        id: "R-04",
        title: "GET /api/rbac/roles/{id}/users and /delegations: no organization fields; GUARD 403",
        async run(f) {
            const actors = await rbacActors();
            const roles = await roleIdsByCode(actors[0].cookie);
            const superRole = roles.SUPER_ADMIN;
            if (!superRole) skip("role SUPER_ADMIN not found");
            const superEmail = account("TEST_SUPERADMIN")?.email?.toLowerCase();
            for (const { label, cookie } of actors) {
                const users = await request("GET", `/api/rbac/roles/${superRole.id}/users`, { cookie });
                const rows = jsonOf(users)?.data ?? [];
                check(f, users.status === 200, `${label}: SUPER_ADMIN role users → ${users.status} ${jsonOf(users)?.message ?? ""}`);
                check(f, findOrganizationKeys(rows).length === 0, `${label}: organization fields in role users: ${findOrganizationKeys(rows).slice(0, 3).join(", ")}`);
                if (superEmail) check(f, rows.some((u) => u.email?.toLowerCase() === superEmail), `${label}: TEST_SUPERADMIN not listed in SUPER_ADMIN role users`);
                check(f, rows.every((u) => !("password_hash" in u)), `${label}: password_hash exposed`);
                for (const role of Object.values(roles)) {
                    const del = await request("GET", `/api/rbac/roles/${role.id}/delegations`, { cookie });
                    check(f, del.status === 200, `${label}: ${role.code} delegations → ${del.status}`);
                    check(f, findOrganizationKeys(jsonOf(del)?.data ?? []).length === 0, `${label}: organization fields in ${role.code} delegations`);
                }
                const bad = await request("GET", "/api/rbac/roles/not-a-uuid/users", { cookie });
                check(f, bad.status === 400, `${label}: invalid role id → ${bad.status} (want 400)`);
            }
            await guardDenied(f, "GET", `/api/rbac/roles/${superRole.id}/users`);
            await guardDenied(f, "GET", `/api/rbac/roles/${superRole.id}/delegations`);
            return `${actors.map((a) => a.label).join(" + ")}: users 200 (SUPER_ADMIN user listed), delegations 200 for ${Object.keys(roles).length} roles${guardNote()}`;
        },
    },
    {
        id: "R-05",
        title: "GET /api/rbac/roles/permission-matrix: no organization filter/fields; GUARD 403",
        async run(f) {
            const actors = await rbacActors();
            const roles = await roleIdsByCode(actors[0].cookie);
            const ids = ["SUPER_ADMIN", "ADMIN"].map((code) => roles[code]?.id).filter(Boolean);
            if (ids.length === 0) skip("system roles not found");
            const totals = new Set();
            for (const { label, cookie } of actors) {
                const res = await request("GET", `/api/rbac/roles/permission-matrix?limit=100&roleIds=${ids.join(",")}`, { cookie });
                const body = jsonOf(res);
                const rows = body?.data ?? [];
                check(f, res.status === 200, `${label}: matrix → ${res.status} ${body?.message ?? ""}`);
                check(f, rows.length > 0 && rows.every((r) => typeof r.is_granted === "boolean" && ids.includes(r.role_id)), `${label}: matrix rows malformed (${rows.length})`);
                check(f, findOrganizationKeys(rows).length === 0, `${label}: organization fields in matrix: ${findOrganizationKeys(rows).slice(0, 3).join(", ")}`);
                check(f, body?.pagination?.total === ids.length, `${label}: pagination.total ${body?.pagination?.total} (want ${ids.length} roles)`);
                totals.add(JSON.stringify(rows.map((r) => [r.role_id, r.permission_id, r.is_granted])));
                const legacy = await request("GET", `/api/rbac/roles/permission-matrix?limit=1&organizationId=not-a-uuid`, { cookie });
                check(f, legacy.status === 200, `${label}: legacy organizationId param → ${legacy.status} (want 200, ignored)`);
                const bad = await request("GET", `/api/rbac/roles/permission-matrix?moduleId=not-a-uuid`, { cookie });
                check(f, bad.status === 400, `${label}: invalid moduleId → ${bad.status} (want 400)`);
            }
            check(f, totals.size === 1, "SUPER_ADMIN and ADMIN got different matrices");
            await guardDenied(f, "GET", "/api/rbac/roles/permission-matrix");
            return `${actors.map((a) => a.label).join(" + ")}: 200, same matrix, no organization fields${guardNote()}`;
        },
    },
    {
        id: "R-06",
        title: "Delegation CRUD (SUPER_ADMIN) without organization; duplicate pair → 409; ADMIN read-only (system-level codes)",
        async run(f) {
            const { superAdmin, admin } = await rbacWriters();
            const fx = await fixtureRoles(superAdmin.cookie, "R06", 2);
            let kept = 0;
            try {
                const [a, b] = fx.ids;
                const cookie = superAdmin.cookie;
                const made = await request("POST", "/api/rbac/delegations", { cookie, body: { delegatorRoleId: a, targetRoleId: b, canCreateUsers: true, organizationId: ZERO_UUID } });
                const d = jsonOf(made)?.data;
                check(f, made.status === 201 && d?.can_create_users === true && d?.is_active === true, `create → ${made.status} ${jsonOf(made)?.message ?? ""}`);
                check(f, findOrganizationKeys(d ?? {}).length === 0, "organization field in created delegation");
                const dup = await request("POST", "/api/rbac/delegations", { cookie, body: { delegatorRoleId: a, targetRoleId: b } });
                check(f, dup.status === 409, `duplicate pair → ${dup.status} (want 409)`);
                const same = await request("POST", "/api/rbac/delegations", { cookie, body: { delegatorRoleId: a, targetRoleId: a } });
                check(f, same.status === 400, `delegator = target → ${same.status} (want 400)`);
                const readers = [superAdmin, ...(admin ? [admin] : [])];
                for (const { label, cookie: c } of readers) {
                    const list = await request("GET", `/api/rbac/delegations?delegatorRoleId=${a}`, { cookie: c });
                    const rows = jsonOf(list)?.data ?? [];
                    check(f, list.status === 200 && rows.length === 1 && rows[0].id === d?.id && jsonOf(list)?.pagination?.total === 1, `${label}: list by delegator → ${list.status}, ${rows.length} rows`);
                    check(f, findOrganizationKeys(rows).length === 0, `${label}: organization fields in delegation list`);
                    const detail = await request("GET", `/api/rbac/delegations/${d?.id}`, { cookie: c });
                    check(f, detail.status === 200 && typeof jsonOf(detail)?.data?.delegator_role_name === "string" && findOrganizationKeys(jsonOf(detail)?.data ?? {}).length === 0, `${label}: detail → ${detail.status}`);
                }
                if (admin) {
                    const writes = [
                        ["POST", "/api/rbac/delegations", { delegatorRoleId: b, targetRoleId: a }],
                        ["PATCH", `/api/rbac/delegations/${d?.id}`, { canManageUsers: true }],
                        ["DELETE", `/api/rbac/delegations/${d?.id}`, undefined],
                    ];
                    for (const [method, url, body] of writes) {
                        const res = await request(method, url, { cookie: admin.cookie, body });
                        check(f, res.status === 403, `ADMIN: ${method} ${url} → ${res.status} (want 403: rbac.delegations.* writes are system-level)`);
                    }
                }
                const patch = await request("PATCH", `/api/rbac/delegations/${d?.id}`, { cookie, body: { canAssignRole: true } });
                check(f, patch.status === 200 && jsonOf(patch)?.data?.can_assign_role === true && jsonOf(patch)?.data?.can_create_users === true, `PATCH → ${patch.status}`);
                const unknown = await request("PATCH", `/api/rbac/delegations/${d?.id}`, { cookie, body: { organizationId: ZERO_UUID } });
                check(f, unknown.status === 400, `PATCH organizationId → ${unknown.status} (want 400)`);
                const del = await request("DELETE", `/api/rbac/delegations/${d?.id}`, { cookie });
                check(f, del.status === 200 && jsonOf(del)?.data?.is_active === false, `DELETE (deactivate) → ${del.status}`);
                const missing = await request("GET", `/api/rbac/delegations/${ZERO_UUID}`, { cookie });
                check(f, missing.status === 404, `unknown id → ${missing.status} (want 404)`);
                const bad = await request("GET", "/api/rbac/delegations/not-a-uuid", { cookie });
                check(f, bad.status === 400, `invalid id → ${bad.status} (want 400)`);
            } finally {
                kept += await fx.cleanup();
            }
            await guardDenied(f, "GET", "/api/rbac/delegations");
            await guardDenied(f, "POST", "/api/rbac/delegations", { delegatorRoleId: ZERO_UUID, targetRoleId: ZERO_UUID });
            return `SUPER_ADMIN: 201 / 409 / list / detail / PATCH / DELETE${admin ? "; ADMIN: read 200, writes 403" : "; ADMIN not checked"}; ${kept} fixture role(s) left inactive (removed delegations stay as rows)${guardNote()}`;
        },
    },
    {
        id: "R-07",
        title: "Permission grant CRUD (SUPER_ADMIN) without organization; duplicate → 409; ADMIN read-only (system-level codes)",
        async run(f) {
            const { superAdmin, admin } = await rbacWriters();
            const permission = await anyActivePermission(superAdmin.cookie);
            const fx = await fixtureRoles(superAdmin.cookie, "R07", 2);
            try {
                const [a, b] = fx.ids;
                const cookie = superAdmin.cookie;
                const made = await request("POST", "/api/rbac/permission-grants", { cookie, body: { delegatorRoleId: a, targetRoleId: b, permissionId: permission.id } });
                const g = jsonOf(made)?.data;
                check(f, made.status === 201 && g?.permission_id === permission.id, `create → ${made.status} ${jsonOf(made)?.message ?? ""}`);
                const dup = await request("POST", "/api/rbac/permission-grants", { cookie, body: { delegatorRoleId: a, targetRoleId: b, permissionId: permission.id } });
                check(f, dup.status === 409, `duplicate → ${dup.status} (want 409)`);
                for (const { label, cookie: c } of [superAdmin, ...(admin ? [admin] : [])]) {
                    const list = await request("GET", `/api/rbac/permission-grants?delegatorRoleId=${a}`, { cookie: c });
                    const rows = jsonOf(list)?.data ?? [];
                    check(f, list.status === 200 && rows.length === 1 && rows[0].permission_code === permission.code && findOrganizationKeys(rows).length === 0, `${label}: list by delegator → ${list.status}, ${rows.length} rows`);
                    const detail = await request("GET", `/api/rbac/permission-grants/${g?.id}`, { cookie: c });
                    check(f, detail.status === 200 && jsonOf(detail)?.data?.id === g?.id, `${label}: detail → ${detail.status}`);
                }
                if (admin) {
                    const create = await request("POST", "/api/rbac/permission-grants", { cookie: admin.cookie, body: { delegatorRoleId: b, targetRoleId: a, permissionId: permission.id } });
                    check(f, create.status === 403, `ADMIN: create grant → ${create.status} (want 403)`);
                    const remove = await request("DELETE", `/api/rbac/permission-grants/${g?.id}`, { cookie: admin.cookie });
                    check(f, remove.status === 403, `ADMIN: DELETE grant → ${remove.status} (want 403)`);
                }
                const del = await request("DELETE", `/api/rbac/permission-grants/${g?.id}`, { cookie });
                check(f, del.status === 200 && !("involves_system_role" in (jsonOf(del)?.data ?? {})), `DELETE → ${del.status}`);
                const gone = await request("GET", `/api/rbac/permission-grants/${g?.id}`, { cookie });
                check(f, gone.status === 404, `after DELETE → ${gone.status} (want 404)`);
                const unknownPermission = await request("POST", "/api/rbac/permission-grants", { cookie, body: { delegatorRoleId: a, targetRoleId: b, permissionId: ZERO_UUID } });
                check(f, unknownPermission.status === 400, `unknown permission → ${unknownPermission.status} (want 400)`);
            } finally {
                await fx.cleanup();
            }
            await guardDenied(f, "GET", "/api/rbac/permission-grants");
            return `SUPER_ADMIN: 201 / 409 / list / detail / DELETE → 404${admin ? "; ADMIN: read 200, writes 403" : "; ADMIN not checked"}${guardNote()}`;
        },
    },
    {
        id: "R-08",
        title: "POST /api/rbac/permission-grants/validate (SUPER_ADMIN): valid, unknown permission, invalid input; ADMIN 403",
        async run(f) {
            const { superAdmin, admin } = await rbacWriters();
            const system = await roleIdsByCode(superAdmin.cookie);
            const permission = await anyActivePermission(superAdmin.cookie);
            const fx = await fixtureRoles(superAdmin.cookie, "R08", 2);
            try {
                const [a, b] = fx.ids;
                const validate = (body, cookie = superAdmin.cookie) => request("POST", "/api/rbac/permission-grants/validate", { cookie, body });
                const ok = await validate({ delegatorRoleId: a, targetRoleId: b, permissionIds: [permission.id] });
                check(f, ok.status === 200 && jsonOf(ok)?.data?.valid === true && jsonOf(ok)?.data?.reason === null, `valid proposal → ${ok.status} ${JSON.stringify(jsonOf(ok)?.data)}`);
                const unknown = jsonOf(await validate({ delegatorRoleId: a, targetRoleId: b, permissionIds: [permission.id, ZERO_UUID] }))?.data;
                check(f, unknown?.valid === false && unknown?.invalidPermissions?.includes(ZERO_UUID) && unknown?.reason === "GRANT_POLICY_VIOLATION", `unknown permission → ${JSON.stringify(unknown)}`);
                const input = jsonOf(await validate({ delegatorRoleId: a, targetRoleId: a, permissionIds: [] }))?.data;
                check(f, input?.valid === false && input?.reason === "INVALID_INPUT", `same role → ${JSON.stringify(input)}`);
                if (system.ADMIN) {
                    const sys = jsonOf(await validate({ delegatorRoleId: system.ADMIN.id, targetRoleId: a, permissionIds: [permission.id] }))?.data;
                    check(f, sys?.valid === true, `SUPER_ADMIN: system role proposal → ${JSON.stringify(sys)}`);
                }
                if (admin) {
                    const denied = await validate({ delegatorRoleId: a, targetRoleId: b, permissionIds: [permission.id] }, admin.cookie);
                    check(f, denied.status === 403, `ADMIN: validate → ${denied.status} (want 403: needs rbac.permission_grants.create)`);
                }
            } finally {
                await fx.cleanup();
            }
            await guardDenied(f, "POST", "/api/rbac/permission-grants/validate", { delegatorRoleId: ZERO_UUID, targetRoleId: ZERO_UUID, permissionIds: [] });
            return `SUPER_ADMIN: valid / invalid permission / INVALID_INPUT / system role allowed${admin ? "; ADMIN 403" : ""}${guardNote()}`;
        },
    },
    {
        id: "R-09",
        title: "Role inheritance CRUD (SUPER_ADMIN) without organization; duplicate and cycle → 409; validate; ADMIN read-only",
        async run(f) {
            const { superAdmin, admin } = await rbacWriters();
            const fx = await fixtureRoles(superAdmin.cookie, "R09", 3);
            try {
                const [a, b, c] = fx.ids;
                const cookie = superAdmin.cookie;
                const validate = async (body) => jsonOf(await request("POST", "/api/rbac/role-inheritance/validate", { cookie, body }))?.data;
                const made = await request("POST", "/api/rbac/role-inheritance", { cookie, body: { parentRoleId: a, childRoleId: b } });
                const link = jsonOf(made)?.data;
                check(f, made.status === 201 && link?.parent_role_id === a, `create a→b → ${made.status} ${jsonOf(made)?.message ?? ""}`);
                const second = await request("POST", "/api/rbac/role-inheritance", { cookie, body: { parentRoleId: b, childRoleId: c } });
                check(f, second.status === 201, `create b→c → ${second.status}`);
                const dup = await request("POST", "/api/rbac/role-inheritance", { cookie, body: { parentRoleId: a, childRoleId: b } });
                check(f, dup.status === 409, `duplicate → ${dup.status} (want 409)`);
                const cycleCheck = await validate({ parentRoleId: c, childRoleId: a });
                check(f, cycleCheck?.valid === false && cycleCheck?.reason === "CIRCULAR_INHERITANCE", `validate c→a → ${JSON.stringify(cycleCheck)}`);
                const cycle = await request("POST", "/api/rbac/role-inheritance", { cookie, body: { parentRoleId: c, childRoleId: a } });
                check(f, cycle.status === 409, `create cycle c→a → ${cycle.status} (want 409)`);
                const fine = await validate({ parentRoleId: a, childRoleId: c });
                check(f, fine?.valid === true && fine?.reason === null, `validate a→c (redundant, not a cycle) → ${JSON.stringify(fine)}`);
                const self = await validate({ parentRoleId: a, childRoleId: a });
                check(f, self?.reason === "INVALID_OR_SELF_INHERITANCE", `validate self → ${JSON.stringify(self)}`);
                for (const { label, cookie: rc } of [superAdmin, ...(admin ? [admin] : [])]) {
                    const list = await request("GET", `/api/rbac/role-inheritance?parentRoleId=${a}`, { cookie: rc });
                    check(f, list.status === 200 && (jsonOf(list)?.data ?? []).length === 1 && findOrganizationKeys(jsonOf(list)?.data ?? []).length === 0, `${label}: list by parent → ${list.status}`);
                    const detail = await request("GET", `/api/rbac/role-inheritance/${link?.id}`, { cookie: rc });
                    check(f, detail.status === 200 && typeof jsonOf(detail)?.data?.child_role_name === "string", `${label}: detail → ${detail.status}`);
                }
                if (admin) {
                    const writes = [
                        ["POST", "/api/rbac/role-inheritance", { parentRoleId: a, childRoleId: c }],
                        ["POST", "/api/rbac/role-inheritance/validate", { parentRoleId: a, childRoleId: c }],
                        ["DELETE", `/api/rbac/role-inheritance/${link?.id}`, undefined],
                    ];
                    for (const [method, url, body] of writes) {
                        const res = await request(method, url, { cookie: admin.cookie, body });
                        check(f, res.status === 403, `ADMIN: ${method} ${url} → ${res.status} (want 403)`);
                    }
                }
                for (const res of [made, second]) {
                    const id = jsonOf(res)?.data?.id;
                    if (!id) continue;
                    const del = await request("DELETE", `/api/rbac/role-inheritance/${id}`, { cookie });
                    check(f, del.status === 200 && !("involves_system_role" in (jsonOf(del)?.data ?? {})), `DELETE → ${del.status}`);
                }
                const gone = await request("GET", `/api/rbac/role-inheritance/${link?.id}`, { cookie });
                check(f, gone.status === 404, `after DELETE → ${gone.status} (want 404)`);
            } finally {
                await fx.cleanup();
            }
            await guardDenied(f, "GET", "/api/rbac/role-inheritance");
            await guardDenied(f, "POST", "/api/rbac/role-inheritance/validate", { parentRoleId: ZERO_UUID, childRoleId: ZERO_UUID });
            return `SUPER_ADMIN: 201 / 409 duplicate / 409 cycle / validate / DELETE → 404${admin ? "; ADMIN: read 200, writes and validate 403" : ""}${guardNote()}`;
        },
    },
    {
        id: "R-10",
        title: "GET /api/rbac/permissions/{id}/roles and /impact: no organization filter/fields",
        async run(f) {
            const actors = await rbacActors();
            const permission = await anyActivePermission(actors[0].cookie);
            const seen = new Set();
            for (const { label, cookie } of actors) {
                const roles = await request("GET", `/api/rbac/permissions/${permission.id}/roles`, { cookie });
                const rows = jsonOf(roles)?.data ?? [];
                check(f, roles.status === 200 && rows.some((r) => r.code === "SUPER_ADMIN"), `${label}: roles of ${permission.code} → ${roles.status}, ${rows.map((r) => r.code).join(",")}`);
                check(f, findOrganizationKeys(rows).length === 0, `${label}: organization fields in permission roles`);
                const impact = await request("GET", `/api/rbac/permissions/${permission.id}/impact`, { cookie });
                const data = jsonOf(impact)?.data;
                check(f, impact.status === 200 && data?.directRoleCount === rows.length && data?.potentiallyAffectedUserCount >= 1, `${label}: impact → ${impact.status} ${JSON.stringify({ roles: data?.directRoleCount, users: data?.potentiallyAffectedUserCount })}`);
                check(f, findOrganizationKeys(data ?? {}).length === 0, `${label}: organization fields in impact`);
                seen.add(JSON.stringify([rows.map((r) => r.id), data?.potentiallyAffectedUserCount]));
                const none = await request("GET", `/api/rbac/permissions/${ZERO_UUID}/roles`, { cookie });
                check(f, none.status === 200 && (jsonOf(none)?.data ?? []).length === 0, `${label}: roles of unknown permission → ${none.status}`);
                const missing = await request("GET", `/api/rbac/permissions/${ZERO_UUID}/impact`, { cookie });
                check(f, missing.status === 404, `${label}: impact of unknown permission → ${missing.status} (want 404)`);
                const bad = await request("GET", "/api/rbac/permissions/not-a-uuid/impact", { cookie });
                check(f, bad.status === 400, `${label}: invalid id → ${bad.status} (want 400)`);
            }
            check(f, seen.size === 1, "SUPER_ADMIN and ADMIN got different results");
            await guardDenied(f, "GET", `/api/rbac/permissions/${permission.id}/roles`);
            await guardDenied(f, "GET", `/api/rbac/permissions/${permission.id}/impact`);
            return `${actors.map((x) => x.label).join(" + ")}: ${permission.code} → same roles and impact, no organization fields${guardNote()}`;
        },
    },
    {
        id: "R-11",
        title: "Every /api/rbac handler: logged out → 401; GUARD (and other roles without rbac.* codes) → 403",
        async run(f) {
            const handlers = rbacHandlers();
            const denied = [];
            for (const [label, prefix] of [["GUARD", "TEST_GUARD"], ["SUPERVISOR", "TEST_SUPERVISOR"], ["DATA_ENTRY", "TEST_DATA_ENTRY"]]) {
                const cookie = await sessionFor(prefix);
                if (cookie) denied.push({ label, cookie });
            }
            if (!denied.some((d) => d.label === "GUARD")) skip("needs TEST_GUARD_* (login must succeed)");
            for (const { method, url } of handlers) {
                const body = method === "GET" || method === "DELETE" ? undefined : {};
                const anon = await request(method, url, { body });
                check(f, anon.status === 401, `logged out: ${method} ${url} → ${anon.status} (want 401)`);
                for (const { label, cookie } of denied) {
                    const res = await request(method, url, { cookie, body });
                    check(f, res.status === 403, `${label}: ${method} ${url} → ${res.status} (want 403)`);
                }
            }
            return `${handlers.length} handlers in ${new Set(handlers.map((h) => h.url)).size} routes: logged out 401, ${denied.map((d) => d.label).join(" + ")} 403`;
        },
    },
    {
        id: "R-12",
        title: "Every RBAC mutation writes an audit row without organization (reads audit.audit_logs)",
        async run(f) {
            const databaseUrl = process.env.DATABASE_URL?.trim();
            if (!databaseUrl) skip("needs DATABASE_URL of the database the app under test uses (.env.test)");
            const superAdmin = await sessionFor("TEST_SUPERADMIN");
            if (!superAdmin) skip("needs TEST_SUPERADMIN_*");
            const actorId = (await me(superAdmin)).json?.user?.id;
            const { default: pg } = await import("pg");
            const db = new pg.Client({ connectionString: databaseUrl });
            await db.connect();
            const fx = await fixtureRoles(superAdmin, "R12", 3);
            const expected = new Set();
            try {
                const cookie = superAdmin;
                const [a, b, c] = fx.ids;
                const permission = await anyActivePermission(cookie);
                const act = async (action, method, url, body, want = 200) => {
                    const res = await request(method, url, { cookie, body });
                    check(f, res.status === want, `${action}: ${method} ${url} → ${res.status} (want ${want}) ${jsonOf(res)?.message ?? ""}`);
                    expected.add(action);
                    return jsonOf(res)?.data;
                };
                expected.add("ROLE_CREATED");
                await act("ROLE_UPDATED", "PATCH", `/api/rbac/roles/${c}`, { name: `Smoke R12 renamed ${RUN_ID}` });
                await act("ROLE_STATUS_UPDATED", "PATCH", `/api/rbac/roles/${c}/status`, { isActive: true });
                await act("ROLE_PERMISSIONS_ADDED", "POST", `/api/rbac/roles/${c}/permissions`, { permissionIds: [permission.id] });
                await act("ROLE_PERMISSIONS_REPLACED", "PUT", `/api/rbac/roles/${c}/permissions`, { permissionIds: [permission.id] });
                await act("ROLE_PERMISSION_REMOVED", "DELETE", `/api/rbac/roles/${c}/permissions/${permission.id}`);
                const d = await act("DELEGATION_CREATED", "POST", "/api/rbac/delegations", { delegatorRoleId: a, targetRoleId: b }, 201);
                await act("DELEGATION_UPDATED", "PATCH", `/api/rbac/delegations/${d?.id}`, { canAssignRole: true });
                await act("DELEGATION_REMOVED", "DELETE", `/api/rbac/delegations/${d?.id}`);
                const g = await act("PERMISSION_GRANT_CREATED", "POST", "/api/rbac/permission-grants", { delegatorRoleId: a, targetRoleId: b, permissionId: permission.id }, 201);
                await act("PERMISSION_GRANT_REMOVED", "DELETE", `/api/rbac/permission-grants/${g?.id}`);
                const i = await act("ROLE_INHERITANCE_CREATED", "POST", "/api/rbac/role-inheritance", { parentRoleId: a, childRoleId: b }, 201);
                await act("ROLE_INHERITANCE_REMOVED", "DELETE", `/api/rbac/role-inheritance/${i?.id}`);
                // Catalog: no-op updates of an existing module and permission (same values), so nothing changes.
                const catalogModule = jsonOf(await request("GET", `/api/rbac/modules/${permission.module_id}`, { cookie }))?.data;
                if (catalogModule?.id) {
                    await act("MODULE_UPDATED", "PATCH", `/api/rbac/modules/${catalogModule.id}`, { name: catalogModule.name });
                    await act("MODULE_STATUS_UPDATED", "PATCH", `/api/rbac/modules/${catalogModule.id}/status`, { isActive: catalogModule.is_active });
                } else {
                    f.push(`module ${permission.module_id} not readable`);
                }
                await act("PERMISSION_UPDATED", "PATCH", `/api/rbac/permissions/${permission.id}`, { name: permission.name });
                await act("PERMISSION_STATUS_UPDATED", "PATCH", `/api/rbac/permissions/${permission.id}/status`, { isActive: permission.is_active });
                // MODULE_CREATED / PERMISSION_CREATED add catalog rows that no API can delete: only on request.
                if (process.env.SMOKE_ALLOW_CATALOG_WRITES === "1") {
                    const m = await act("MODULE_CREATED", "POST", "/api/rbac/modules", { name: `Smoke R12 ${RUN_ID}`, code: `SMOKE_R12_${RUN_ID}` }, 201);
                    await act("PERMISSION_CREATED", "POST", "/api/rbac/permissions", { moduleId: m?.id, name: `Smoke R12 ${RUN_ID}`, code: `SMOKE_R12_${RUN_ID}`.toUpperCase() }, 201); // route rule is ^[A-Z][A-Z0-9_]*$ (see TASKS P5 notes)
                }
            } finally {
                const kept = await fx.cleanup();
                if (kept === 0) expected.add("ROLE_DELETED");
            }
            try {
                const rows = (await db.query(
                    // to_jsonb(a)->>'organization_id' works before and after contract migration 0005 (column gone → NULL).
                    `SELECT action, to_jsonb(a)->>'organization_id' AS organization_id, entity_type, old_values, new_values
                       FROM audit.audit_logs AS a
                      WHERE actor_id = $1 AND created_at >= (SELECT MIN(created_at) FROM audit.audit_logs WHERE actor_id = $1 AND action = 'ROLE_CREATED' AND new_values->>'code' = $2)
                      ORDER BY created_at`,
                    [actorId, `SMOKE_R12_0_${RUN_ID}`],
                )).rows;
                const actions = new Set(rows.map((r) => r.action));
                for (const action of expected) check(f, actions.has(action), `no audit row for ${action}`);
                const withOrg = rows.filter((r) => r.organization_id !== null);
                check(f, withOrg.length === 0, `${withOrg.length} audit row(s) with organization_id: ${[...new Set(withOrg.map((r) => r.action))].join(", ")}`);
                const orgKeys = rows.flatMap((r) => [...findOrganizationKeys(r.old_values ?? {}), ...findOrganizationKeys(r.new_values ?? {})].map((k) => `${r.action}:${k}`));
                check(f, orgKeys.length === 0, `organization keys in audit values: ${orgKeys.slice(0, 5).join(", ")}`);
                const missingCatalog = process.env.SMOKE_ALLOW_CATALOG_WRITES === "1" ? "" : "; MODULE_CREATED/PERMISSION_CREATED not exercised (SMOKE_ALLOW_CATALOG_WRITES=1 — adds catalog rows no API deletes)";
                return `${expected.size} audited actions, ${rows.length} rows, all organization_id NULL and no organization keys${missingCatalog}`;
            } finally {
                await db.end();
            }
        },
    },
    ...["R-13"].map((id) => ({ id, title: "RBAC (P5)", pending: true })),
    {
        id: "C-01",
        title: "GET /api/company: logged out 401; every role 200, no organization fields; /api/auth/me permissions match",
        async run(f) {
            const anon = await request("GET", "/api/company");
            check(f, anon.status === 401, `logged out → ${anon.status} (want 401)`);
            const seen = [];
            let company = "";
            for (const [label, prefix] of COMPANY_ROLES) {
                const cookie = await sessionFor(prefix);
                if (!cookie) continue;
                const res = await request("GET", "/api/company", { cookie });
                const data = jsonOf(res)?.data;
                check(f, res.status === 200, `${label} → ${res.status} (want 200)`);
                check(f, typeof data?.name === "string" && data.name.length > 0 && typeof data?.code === "string", `${label}: name/code missing`);
                check(f, typeof data?.timezone === "string" && data?.address !== null && typeof data?.address === "object", `${label}: timezone/address missing`);
                check(f, findOrganizationKeys(jsonOf(res) ?? {}).length === 0, `${label}: organization fields in response`);
                // P7-02: /api/auth/me tells the UI what to show; it must agree with what the API enforces.
                const meUser = jsonOf(await request("GET", "/api/auth/me", { cookie }))?.user ?? {};
                const can = (code) => meUser.is_super_admin === true || (meUser.permissions ?? []).includes(code);
                const expectEdit = label === "SUPER_ADMIN";
                const expectReadSettings = label === "SUPER_ADMIN" || label === "ADMIN";
                check(f, Array.isArray(meUser.permissions) && typeof meUser.is_super_admin === "boolean", `${label}: /api/auth/me has no permissions/is_super_admin`);
                check(f, can("company.update") === expectEdit && can("settings.update") === expectEdit, `${label}: me says company/settings.update = ${can("company.update")}/${can("settings.update")} (want ${expectEdit})`);
                check(f, can("settings.read") === expectReadSettings, `${label}: me says settings.read = ${can("settings.read")} (want ${expectReadSettings})`);
                seen.push(label);
                company ||= `"${data?.name}" (${data?.code}, ${data?.timezone})`;
            }
            if (seen.length === 0) skip("needs at least one TEST_* account");
            return `logged out 401; 200 for ${seen.join(", ")}; company ${company}; /api/auth/me edit/read flags match the seed`;
        },
    },
    {
        id: "C-02",
        title: "PATCH /api/company: SUPER_ADMIN ok (+ audit row); ADMIN and GUARD 403; invalid bodies 400",
        async run(f) {
            const superAdmin = await sessionFor("TEST_SUPERADMIN");
            if (!superAdmin) skip("needs TEST_SUPERADMIN_*");
            const anon = await request("PATCH", "/api/company", { body: { description: "x" } });
            check(f, anon.status === 401, `logged out → ${anon.status} (want 401)`);
            const original = jsonOf(await request("GET", "/api/company", { cookie: superAdmin }))?.data;
            if (!original) skip("GET /api/company returned no profile (database not seeded?)");
            const marker = `Smoke C-02 ${RUN_ID}`;
            const denied = [];
            for (const [label, prefix] of [["ADMIN", "TEST_ADMIN"], ["GUARD", "TEST_GUARD"]]) {
                const cookie = await sessionFor(prefix);
                if (!cookie) continue;
                const res = await request("PATCH", "/api/company", { cookie, body: { description: marker } });
                check(f, res.status === 403, `${label} → ${res.status} (want 403: company.update is system-level)`);
                denied.push(label);
            }
            const bad = [
                [{}, "empty body"],
                [{ organizationId: ZERO_UUID }, "organizationId"],
                [{ status: "ACTIVE" }, "status"],
                [{ name: "" }, "empty name"],
                [{ timezone: "Mars/Olympus" }, "bad timezone"],
                [{ email: "nope" }, "bad email"],
            ];
            for (const [body, why] of bad) {
                const res = await request("PATCH", "/api/company", { cookie: superAdmin, body });
                check(f, res.status === 400, `${why} → ${res.status} (want 400)`);
            }
            const invalidJson = await request("PATCH", "/api/company", { cookie: superAdmin, body: "{not json" });
            check(f, invalidJson.status === 400, `invalid JSON → ${invalidJson.status} (want 400)`);

            const ok = await request("PATCH", "/api/company", { cookie: superAdmin, body: { description: marker, phone: "0000000000" } });
            const after = jsonOf(ok)?.data;
            check(f, ok.status === 200 && after?.description === marker && after?.phone === "0000000000", `SUPER_ADMIN PATCH → ${ok.status} ${jsonOf(ok)?.message ?? ""}`);
            check(f, after?.name === original.name && after?.code === original.code, "PATCH changed fields it was not given");
            const reread = jsonOf(await request("GET", "/api/company", { cookie: superAdmin }))?.data;
            check(f, reread?.description === marker, "GET after PATCH does not show the change");
            const restore = await request("PATCH", "/api/company", { cookie: superAdmin, body: { description: original.description, phone: original.phone } });
            check(f, restore.status === 200 && jsonOf(restore)?.data?.description === original.description, `restore → ${restore.status}`);

            const audited = await withDb(async (db) => {
                const rows = (await db.query(
                    `SELECT to_jsonb(a)->>'organization_id' AS organization_id, new_values FROM audit.audit_logs AS a
                      WHERE action = 'COMPANY_PROFILE_UPDATED' AND new_values->>'description' = $1`,
                    [marker],
                )).rows;
                check(f, rows.length === 1, `audit rows for the PATCH: ${rows.length} (want 1)`);
                check(f, rows.every((r) => r.organization_id === null), "audit row has organization_id");
                return rows.length;
            });
            return `SUPER_ADMIN 200 + restored; ${denied.length ? `${denied.join(" + ")} 403; ` : ""}7 invalid bodies 400; ${audited === null ? "audit row not checked (no DATABASE_URL)" : "1 audit row, organization_id NULL"}`;
        },
    },
    {
        id: "C-03",
        title: "GET/PUT /api/company/settings round-trip (SUPER_ADMIN); ADMIN read-only; GUARD 403",
        async run(f) {
            const superAdmin = await sessionFor("TEST_SUPERADMIN");
            if (!superAdmin) skip("needs TEST_SUPERADMIN_*");
            const key = "smoke.c03"; // fixed key: no delete API, so the row is reused, not accumulated
            const put = (cookie, body) => request("PUT", "/api/company/settings", { cookie, body });
            const anon = await request("GET", "/api/company/settings");
            check(f, anon.status === 401, `logged out → ${anon.status} (want 401)`);

            const first = { run: RUN_ID, nested: { enabled: true, items: [1, "two"] } };
            const created = await put(superAdmin, { setting_key: key, setting_value: first });
            check(f, created.status === 200 && isDeepStrictEqual(jsonOf(created)?.data?.setting_value, first), `PUT → ${created.status} ${jsonOf(created)?.message ?? ""}`);
            const list = await request("GET", "/api/company/settings", { cookie: superAdmin });
            const row = (jsonOf(list)?.data ?? []).find((s) => s.setting_key === key);
            check(f, list.status === 200 && isDeepStrictEqual(row?.setting_value, first), `GET after PUT → ${list.status}, value ${JSON.stringify(row?.setting_value)}`);
            check(f, findOrganizationKeys(jsonOf(list) ?? {}).length === 0, "organization fields in settings list");
            const second = { run: RUN_ID, replaced: true };
            const replaced = await put(superAdmin, { setting_key: key, setting_value: second });
            check(f, replaced.status === 200 && isDeepStrictEqual(jsonOf(replaced)?.data?.setting_value, second), `PUT again (replace) → ${replaced.status}`);
            const textValue = await put(superAdmin, { setting_key: key, setting_value: "plain text" });
            check(f, textValue.status === 200 && jsonOf(textValue)?.data?.setting_value === "plain text", `PUT string value → ${textValue.status}`);
            for (const [body, why] of [[{ setting_key: key }, "no value"], [{ setting_value: 1 }, "no key"], [{ setting_key: key, setting_value: false }, "falsy value"], [{ setting_key: "k".repeat(151), setting_value: 1 }, "key too long"]]) {
                const res = await put(superAdmin, body);
                check(f, res.status === 400, `${why} → ${res.status} (want 400)`);
            }
            const notes = [];
            const admin = await sessionFor("TEST_ADMIN");
            if (admin) {
                const read = await request("GET", "/api/company/settings", { cookie: admin });
                check(f, read.status === 200, `ADMIN GET → ${read.status} (want 200: settings.read)`);
                const write = await put(admin, { setting_key: key, setting_value: { by: "admin" } });
                check(f, write.status === 403, `ADMIN PUT → ${write.status} (want 403: settings.update is system-level)`);
                notes.push("ADMIN GET 200 / PUT 403");
            }
            const guard = await sessionFor("TEST_GUARD");
            if (guard) {
                for (const [method, body] of [["GET", undefined], ["PUT", { setting_key: key, setting_value: 1 }]]) {
                    const res = await request(method, "/api/company/settings", { cookie: guard, body });
                    check(f, res.status === 403, `GUARD ${method} → ${res.status} (want 403)`);
                }
                notes.push("GUARD 403");
            }
            const audited = await withDb(async (db) => {
                const n = (await db.query(
                    `SELECT COUNT(*)::int AS n FROM audit.audit_logs AS a
                      WHERE action = 'APP_SETTING_UPDATED' AND to_jsonb(a)->>'organization_id' IS NULL
                        AND new_values->>'setting_key' = $1 AND new_values->'setting_value'->>'run' = $2`,
                    [key, RUN_ID],
                )).rows[0].n;
                check(f, n === 2, `audit rows for the two object PUTs: ${n} (want 2)`);
                return n;
            });
            return `SUPER_ADMIN PUT/GET/replace round-trip, 4 invalid bodies 400; ${notes.join("; ")}${audited === null ? "; audit not checked" : "; audited"}; leaves setting "${key}"`;
        },
    },
    {
        id: "C-04",
        title: "GET /api/company/statistics: counts match core.users; GUARD 403",
        async run(f) {
            const superAdmin = await sessionFor("TEST_SUPERADMIN") ?? await sessionFor("TEST_ADMIN");
            if (!superAdmin) skip("needs TEST_SUPERADMIN_* or TEST_ADMIN_*");
            const anon = await request("GET", "/api/company/statistics");
            check(f, anon.status === 401, `logged out → ${anon.status} (want 401)`);
            const res = await request("GET", "/api/company/statistics", { cookie: superAdmin });
            const data = jsonOf(res)?.data ?? {};
            check(f, res.status === 200, `→ ${res.status} (want 200)`);
            const keys = ["total_users", "active_users", "invited_users", "suspended_users", "disabled_users", "locked_users"];
            check(f, keys.every((k) => Number.isInteger(data[k])), `integer counts: ${JSON.stringify(data)}`);
            check(f, findOrganizationKeys(data).length === 0 && !("total_members" in data), "organization/membership fields in statistics");
            const byStatus = keys.slice(1).reduce((sum, k) => sum + data[k], 0);
            check(f, byStatus === data.total_users, `status counts sum to ${byStatus}, total ${data.total_users}`);
            const compared = await withDb(async (db) => {
                const row = (await db.query(
                    `SELECT COUNT(*)::int AS total_users,
                            COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_users,
                            COUNT(*) FILTER (WHERE status = 'INVITED')::int AS invited_users,
                            COUNT(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended_users,
                            COUNT(*) FILTER (WHERE status = 'DISABLED')::int AS disabled_users,
                            COUNT(*) FILTER (WHERE status = 'LOCKED')::int AS locked_users
                       FROM core.users`,
                )).rows[0];
                for (const k of keys) check(f, row[k] === data[k], `${k}: API ${data[k]}, core.users ${row[k]}`);
                return row;
            });
            const guard = await sessionFor("TEST_GUARD");
            if (guard) {
                const g = await request("GET", "/api/company/statistics", { cookie: guard });
                check(f, g.status === 403, `GUARD → ${g.status} (want 403: users.read)`);
            }
            return `${JSON.stringify(data)}${compared ? " = core.users" : " (not compared: no DATABASE_URL)"}${guard ? "; GUARD 403" : ""}`;
        },
    },
    {
        id: "C-05",
        title: "GET /api/admin/users: no organization fields; users.read/users.create decide (GUARD 403)",
        async run(f) {
            const anon = await request("GET", "/api/admin/users");
            check(f, anon.status === 401, `logged out GET → ${anon.status} (want 401)`);
            const anonPost = await request("POST", "/api/admin/users", { body: {} });
            check(f, anonPost.status === 401, `logged out POST → ${anonPost.status} (want 401)`);
            const readers = [];
            for (const [label, prefix] of [["SUPER_ADMIN", "TEST_SUPERADMIN"], ["ADMIN", "TEST_ADMIN"]]) {
                const cookie = await sessionFor(prefix);
                if (!cookie) continue;
                const res = await request("GET", "/api/admin/users?limit=100", { cookie });
                const rows = jsonOf(res)?.data ?? [];
                check(f, res.status === 200 && Array.isArray(rows) && rows.length > 0, `${label} → ${res.status}, ${rows.length} rows ${jsonOf(res)?.message ?? ""}`);
                check(f, findOrganizationKeys(jsonOf(res) ?? {}).length === 0, `${label}: organization fields ${findOrganizationKeys(jsonOf(res) ?? {}).slice(0, 3).join(", ")}`);
                check(f, rows.every((r) => typeof r.user_id === "string" && typeof r.email === "string" && !("password_hash" in r)), `${label}: row shape`);
                const ids = rows.map((r) => r.user_id);
                check(f, new Set(ids).size === ids.length, `${label}: duplicate user rows (join fan-out)`);
                const searched = jsonOf(await request("GET", `/api/admin/users?search=${encodeURIComponent("example.test")}&limit=100`, { cookie }))?.data ?? [];
                check(f, searched.length > 0 && searched.every((r) => r.email.includes("example.test")), `${label}: search returned ${searched.length}`);
                readers.push({ label, count: rows.length });
            }
            if (readers.length === 0) skip("needs TEST_SUPERADMIN_* or TEST_ADMIN_*");
            const compared = await withDb(async (db) => {
                const n = (await db.query("SELECT COUNT(*)::int AS n FROM core.users")).rows[0].n;
                if (n <= 100) for (const r of readers) check(f, r.count === n, `${r.label}: ${r.count} rows, core.users has ${n}`);
                return n;
            });
            const guard = await sessionFor("TEST_GUARD");
            if (guard) {
                const g = await request("GET", "/api/admin/users", { cookie: guard });
                check(f, g.status === 403, `GUARD GET → ${g.status} (want 403: users.read)`);
                const p = await request("POST", "/api/admin/users", { cookie: guard, body: {} });
                check(f, p.status === 403, `GUARD POST → ${p.status} (want 403: users.create)`);
            }
            return `${readers.map((r) => `${r.label} 200 (${r.count} users)`).join(", ")}${compared === null ? "" : ` = core.users ${compared}`}; no organization fields, no duplicates${guard ? "; GUARD GET/POST 403" : ""}; POST create not exercised (stub)`;
        },
    },
    {
        id: "C-06",
        title: "Old /api/organizations and /api/users/me/organizations are gone (404); spec has no organization paths",
        async run(f) {
            const id = "29478c66-9833-47f8-be4b-75642c5991d8";
            const gone = [
                ["GET", "/api/organizations"],
                ["POST", "/api/organizations"],
                ["GET", `/api/organizations/${id}`],
                ["PATCH", `/api/organizations/${id}`],
                ["PATCH", `/api/organizations/${id}/status`],
                ["GET", `/api/organizations/${id}/settings`],
                ["PUT", `/api/organizations/${id}/settings`],
                ["GET", `/api/organizations/${id}/statistics`],
                ["GET", `/api/organizations/${id}/members`],
                ["GET", `/api/organizations/${id}/users`],
                ["GET", "/api/users/me/organizations"],
            ];
            const cookie = await sessionFor("TEST_SUPERADMIN");
            for (const [method, path] of gone) {
                const anon = await request(method, path, method === "GET" ? {} : { body: {} });
                check(f, anon.status === 404, `logged out ${method} ${path} → ${anon.status} (want 404)`);
                if (cookie) {
                    const res = await request(method, path, method === "GET" ? { cookie } : { cookie, body: {} });
                    check(f, res.status === 404, `SUPER_ADMIN ${method} ${path} → ${res.status} (want 404)`);
                }
            }
            const spec = jsonOf(await request("GET", "/api/docs")) ?? {};
            const paths = Object.keys(spec.paths ?? {});
            check(f, paths.length > 0, "spec has paths");
            const orgPaths = paths.filter((p) => /organi[sz]ation/i.test(p));
            check(f, orgPaths.length === 0, `spec paths with "organization": ${orgPaths.slice(0, 3).join(", ")}`);
            const orgTags = (spec.tags ?? []).map((t) => t.name).filter((t) => /organi[sz]ation/i.test(t));
            check(f, orgTags.length === 0, `spec tags with "organization": ${orgTags.join(", ")}`);
            const company = await request("GET", "/api/company", cookie ? { cookie } : {});
            check(f, company.status === (cookie ? 200 : 401), `replacement GET /api/company → ${company.status}`);
            return `${gone.length} old endpoints → 404${cookie ? " (logged out and as SUPER_ADMIN)" : " (logged out only)"}; spec: ${paths.length} paths, none with organization; /api/company ${company.status}`;
        },
    },
];

const ROLE_ACCOUNTS = [
    ["superadmin", "TEST_SUPERADMIN"], ["admin", "TEST_ADMIN"], ["supervisor", "TEST_SUPERVISOR"],
    ["guard", "TEST_GUARD"], ["data_entry", "TEST_DATA_ENTRY"],
];

async function saveSessions(file) {
    const cookies = {};
    for (const [role, prefix] of ROLE_ACCOUNTS) {
        const a = account(prefix);
        if (!a) continue;
        const res = await login(a.email, a.password);
        const profile = res.cookie ? await me(res.cookie) : null;
        if (res.cookie && profile?.status === 200) {
            cookies[role] = res.cookie;
            console.log(`saved  ${role}`);
        } else {
            console.log(`FAILED ${role}: login ${res.status}, /api/auth/me ${profile?.status}`);
        }
    }
    writeFileSync(file, JSON.stringify({ savedAt: new Date().toISOString(), baseUrl: BASE_URL, cookies }, null, 2), { mode: 0o600 });
    console.log(`${Object.keys(cookies).length} session cookie(s) written to ${file} (contains live tokens — delete after use)`);
}

// ---------------------------------------------------------------- runner
function parseArgs(argv) {
    const args = { only: null, list: false, saveSessions: null };
    for (let i = 0; i < argv.length; i += 1) {
        if (argv[i] === "--save-sessions" && argv[i + 1]) {
            args.saveSessions = argv[i + 1];
            i += 1;
            continue;
        }
        if (argv[i] === "--only" && argv[i + 1]) {
            args.only = new Set(argv[i + 1].split(",").map((g) => g.trim().toUpperCase()).filter(Boolean));
            i += 1;
        } else if (argv[i] === "--list") {
            args.list = true;
        } else {
            console.error("Usage: node scripts/smoke.mjs [--only S,A,R,C] [--list] [--save-sessions <file>]");
            process.exit(2);
        }
    }
    if (args.only && [...args.only].some((g) => !["S", "A", "R", "C"].includes(g))) {
        console.error("--only accepts the groups S, A, R, C");
        process.exit(2);
    }
    return args;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (args.saveSessions) {
        await saveSessions(args.saveSessions);
        return;
    }
    const cases = CASES.filter((c) => !args.only || args.only.has(c.id[0]));
    if (args.list) {
        for (const c of cases) console.log(`${c.id}  ${c.pending ? "(not implemented) " : ""}${c.title}`);
        return;
    }

    console.log(`Smoke against ${BASE_URL}${envTestLoaded ? " (env: .env.test)" : ""}\n`);
    const counts = { PASS: 0, FAIL: 0, SKIP: 0 };
    for (const c of cases) {
        if (c.pending) {
            counts.SKIP += 1;
            console.log(`SKIP  ${c.id}  skipped – not implemented yet (${c.title})`);
            continue;
        }
        const failures = [];
        try {
            const summary = await c.run(failures);
            const status = failures.length ? "FAIL" : "PASS";
            counts[status] += 1;
            console.log(`${status}  ${c.id}  ${c.title}${summary ? ` — ${summary}` : ""}`);
            for (const message of failures) console.log(`        ✗ ${message}`);
        } catch (error) {
            if (error instanceof Skip && failures.length === 0) {
                counts.SKIP += 1;
                console.log(`SKIP  ${c.id}  ${c.title} — ${error.message}`);
            } else if (error instanceof Skip) {
                counts.FAIL += 1;
                console.log(`FAIL  ${c.id}  ${c.title} — ${error.message}`);
                for (const message of failures) console.log(`        ✗ ${message}`);
            } else {
                counts.FAIL += 1;
                console.log(`FAIL  ${c.id}  ${c.title} — error: ${error.message}`);
            }
        }
    }
    console.log(`\n${counts.PASS} passed, ${counts.FAIL} failed, ${counts.SKIP} skipped`);
    process.exit(counts.FAIL ? 1 : 0);
}

main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
});
