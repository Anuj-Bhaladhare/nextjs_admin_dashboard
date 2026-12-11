// Shared helpers for scripts/migrate.mjs and scripts/seed.mjs.
// Uses only the existing "pg" dependency and Node built-ins.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// Minimal .env parser: KEY=value, optional surrounding quotes, # comments.
// Precedence like Next.js: real environment > .env.local > .env.
function parseEnvFile(file) {
    const values = {};
    for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) {
            continue;
        }
        const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!match) {
            continue;
        }
        let value = match[2].trim();
        if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        values[match[1]] = value;
    }
    return values;
}

export function loadEnv() {
    const loaded = [];
    for (const name of [".env.local", ".env"]) {
        const file = path.join(ROOT, name);
        if (!existsSync(file)) {
            continue;
        }
        loaded.push(name);
        for (const [key, value] of Object.entries(parseEnvFile(file))) {
            if (process.env[key] === undefined) {
                process.env[key] = value;
            }
        }
    }
    return loaded;
}

export async function connect() {
    const loaded = loadEnv();
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
        throw new Error(`DATABASE_URL is not set (environment, ${loaded.length ? loaded.join(", ") : "no .env files found"}).`);
    }
    const client = new pg.Client({ connectionString });
    await client.connect();
    return client;
}

// Print where we are connected without the password.
export async function describeTarget(client) {
    const result = await client.query("SELECT current_database() AS db, current_user AS usr, inet_server_port() AS port");
    const row = result.rows[0];
    return `database "${row.db}" as "${row.usr}"${row.port ? ` (port ${row.port})` : ""}`;
}

// Run SQL text inside one transaction. Session settings changed by the file
// (SET ..., set_config(..., false)) are reset afterwards so they do not leak.
export async function runInTransaction(client, sql, afterSql) {
    await client.query("BEGIN");
    try {
        await client.query(sql);
        if (afterSql) {
            await afterSql();
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        await client.query("RESET ALL").catch(() => {});
    }
}

export function formatPgError(error) {
    const parts = [error.message];
    if (error.position) {
        parts.push(`(at character ${error.position})`);
    }
    if (error.detail) {
        parts.push(`detail: ${error.detail}`);
    }
    if (error.hint) {
        parts.push(`hint: ${error.hint}`);
    }
    return parts.join(" ");
}
