#!/usr/bin/env node
// Database migrations (TASKS P2-01, docs/DATABASE.md §2).
//
//   node scripts/migrate.mjs                      apply all pending migrations (npm run db:migrate)
//   node scripts/migrate.mjs --status             list applied / pending (npm run db:migrate:status)
//   node scripts/migrate.mjs --mark-applied NAME  record NAME as applied without running it
//   node scripts/migrate.mjs --down NAME          run the "-- down" section of NAME and un-record it
//
// Files: db/migrations/NNNN_description.sql, applied in name order, each in its own transaction;
// the run stops at the first error. Everything above a line that is exactly "-- down" is the up
// part; everything below it is the down part. History: public.schema_migrations(name, applied_at).
// DATABASE_URL comes from the environment, .env.local or .env (in that order of precedence).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, connect, describeTarget, formatPgError, runInTransaction } from "./lib/db.mjs";

const MIGRATIONS_DIR = path.join(ROOT, "db", "migrations");
const FILE_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;
const DOWN_MARKER = /^--\s*down\s*$/im;
// Arbitrary constant: only one migrate run at a time per database.
const ADVISORY_LOCK_KEY = 74_210_001;

function usage(message) {
    if (message) {
        console.error(`Error: ${message}\n`);
    }
    console.error("Usage: node scripts/migrate.mjs [--status | --mark-applied <name> | --down <name>]");
    process.exit(2);
}

function parseArgs(argv) {
    if (argv.length === 0) {
        return { mode: "up" };
    }
    if (argv.length === 1 && argv[0] === "--status") {
        return { mode: "status" };
    }
    if (argv.length === 2 && (argv[0] === "--mark-applied" || argv[0] === "--down")) {
        return { mode: argv[0].slice(2), name: argv[1] };
    }
    return usage(`unknown arguments: ${argv.join(" ")}`);
}

function listMigrationFiles() {
    if (!existsSync(MIGRATIONS_DIR)) {
        return [];
    }
    const files = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql"));
    const invalid = files.filter((file) => !FILE_PATTERN.test(file));
    if (invalid.length) {
        throw new Error(`Migration file names must look like 0001_description.sql: ${invalid.join(", ")}`);
    }
    return files.sort();
}

function readMigration(name) {
    if (!FILE_PATTERN.test(name)) {
        usage(`"${name}" is not a migration file name (expected NNNN_description.sql)`);
    }
    const file = path.join(MIGRATIONS_DIR, name);
    if (!existsSync(file)) {
        usage(`db/migrations/${name} does not exist`);
    }
    const text = readFileSync(file, "utf8");
    const marker = DOWN_MARKER.exec(text);
    if (!marker) {
        return { up: text, down: null };
    }
    return {
        up: text.slice(0, marker.index),
        down: text.slice(marker.index + marker[0].length),
    };
}

async function ensureHistoryTable(client) {
    await client.query(
        `CREATE TABLE IF NOT EXISTS public.schema_migrations (
            name       TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )`,
    );
}

async function historyTableExists(client) {
    const result = await client.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists");
    return result.rows[0].exists;
}

async function appliedMigrations(client) {
    if (!(await historyTableExists(client))) {
        return new Map();
    }
    const result = await client.query("SELECT name, applied_at FROM public.schema_migrations ORDER BY name");
    return new Map(result.rows.map((row) => [row.name, row.applied_at]));
}

async function status(client) {
    const files = listMigrationFiles();
    const applied = await appliedMigrations(client);
    console.log("Migrations:");
    if (files.length === 0) {
        console.log("  (no files in db/migrations)");
    }
    for (const file of files) {
        const at = applied.get(file);
        console.log(at ? `  applied  ${file}  (${at.toISOString()})` : `  pending  ${file}`);
    }
    for (const [name] of applied) {
        if (!files.includes(name)) {
            console.log(`  MISSING  ${name}  (recorded as applied, but the file is not in db/migrations)`);
        }
    }
    const pending = files.filter((file) => !applied.has(file));
    console.log(`\n${applied.size} applied, ${pending.length} pending.`);
}

async function up(client) {
    const applied = await appliedMigrations(client);
    const pending = listMigrationFiles().filter((file) => !applied.has(file));
    if (pending.length === 0) {
        console.log("Nothing to apply — database is up to date.");
        return;
    }
    for (const name of pending) {
        const { up: sql } = readMigration(name);
        process.stdout.write(`Applying ${name} ... `);
        try {
            await runInTransaction(client, sql, async () => {
                await client.query("INSERT INTO public.schema_migrations (name) VALUES ($1)", [name]);
            });
        } catch (error) {
            console.log("FAILED");
            throw new Error(`${name} rolled back: ${formatPgError(error)}. Later migrations were not run.`);
        }
        console.log("done");
    }
}

async function markApplied(client, name) {
    readMigration(name);
    const result = await client.query(
        "INSERT INTO public.schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING",
        [name],
    );
    console.log(result.rowCount === 1
        ? `Recorded ${name} as applied (SQL not executed).`
        : `${name} was already recorded as applied — nothing changed.`);
}

async function down(client, name) {
    const { down: sql } = readMigration(name);
    const applied = await appliedMigrations(client);
    if (!applied.has(name)) {
        usage(`${name} is not recorded as applied`);
    }
    if (sql === null || !sql.trim()) {
        usage(`${name} has no "-- down" section`);
    }
    process.stdout.write(`Reverting ${name} ... `);
    try {
        await runInTransaction(client, sql, async () => {
            await client.query("DELETE FROM public.schema_migrations WHERE name = $1", [name]);
        });
    } catch (error) {
        console.log("FAILED");
        throw new Error(`${name} down rolled back: ${formatPgError(error)}`);
    }
    console.log("done");
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const client = await connect();
    try {
        console.log(`Connected to ${await describeTarget(client)}\n`);
        await client.query("SELECT pg_advisory_lock($1)", [ADVISORY_LOCK_KEY]);
        if (args.mode === "status") {
            // Read-only: does not create the history table.
            if (!(await historyTableExists(client))) {
                console.log("public.schema_migrations does not exist yet — nothing recorded.\n");
            }
            await status(client);
            return;
        }
        await ensureHistoryTable(client);
        if (args.mode === "mark-applied") {
            await markApplied(client, args.name);
        } else if (args.mode === "down") {
            await down(client, args.name);
        } else {
            await up(client);
        }
    } finally {
        await client.query("SELECT pg_advisory_unlock($1)", [ADVISORY_LOCK_KEY]).catch(() => {});
        await client.end();
    }
}

main().catch((error) => {
    console.error(`\nError: ${error.message}`);
    process.exit(1);
});
