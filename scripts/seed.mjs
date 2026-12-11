#!/usr/bin/env node
// Seed data (TASKS P2-01, docs/DATABASE.md §2).
//
//   node scripts/seed.mjs            run every db/seeds/*.sql in name order (npm run db:seed)
//   node scripts/seed.mjs --dev      also run dev-only files (*_dev_*.sql)  (npm run db:seed:dev)
//
// Seed files must be idempotent (INSERT ... ON CONFLICT ...), because they run on every call;
// nothing is recorded. Each file runs in its own transaction; the run stops at the first error.
// Dev-only files are skipped without --dev, and --dev is refused when NODE_ENV=production.
// DATABASE_URL comes from the environment, .env.local or .env (in that order of precedence).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, connect, describeTarget, formatPgError, runInTransaction } from "./lib/db.mjs";

const SEEDS_DIR = path.join(ROOT, "db", "seeds");
const DEV_ONLY = /_dev_/;

async function main() {
    const args = process.argv.slice(2);
    const dev = args.length === 1 && args[0] === "--dev";
    if (args.length > 1 || (args.length === 1 && !dev)) {
        console.error("Usage: node scripts/seed.mjs [--dev]");
        process.exit(2);
    }
    if (dev && process.env.NODE_ENV === "production") {
        console.error("Refusing --dev with NODE_ENV=production.");
        process.exit(2);
    }

    const allFiles = existsSync(SEEDS_DIR)
        ? readdirSync(SEEDS_DIR).filter((file) => file.endsWith(".sql")).sort()
        : [];
    const files = allFiles.filter((file) => dev || !DEV_ONLY.test(file));
    const skipped = allFiles.filter((file) => !files.includes(file));

    if (files.length === 0) {
        console.log("No seed files in db/seeds — nothing to do.");
        return;
    }

    const client = await connect();
    try {
        console.log(`Connected to ${await describeTarget(client)}\n`);
        for (const name of files) {
            const sql = readFileSync(path.join(SEEDS_DIR, name), "utf8");
            process.stdout.write(`Seeding ${name} ... `);
            try {
                await runInTransaction(client, sql);
            } catch (error) {
                console.log("FAILED");
                throw new Error(`${name} rolled back: ${formatPgError(error)}. Later seed files were not run.`);
            }
            console.log("done");
        }
        for (const name of skipped) {
            console.log(`Skipped ${name} (dev only; use --dev)`);
        }
    } finally {
        await client.end();
    }
}

main().catch((error) => {
    console.error(`\nError: ${error.message}`);
    process.exit(1);
});
