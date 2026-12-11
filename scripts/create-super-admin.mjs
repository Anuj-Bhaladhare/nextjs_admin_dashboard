#!/usr/bin/env node
// Create the first SUPER_ADMIN account (TASKS P2-05). Replaces the hand-written SQL in the notes of
// src/app/api/admin/users/route.ts.
//
//   node scripts/create-super-admin.mjs            (npm run db:create-super-admin)
//   node scripts/create-super-admin.mjs --force    create another one although a SUPER_ADMIN exists
//
// Prompts for first name, email and password (hidden, asked twice). Hashes with bcryptjs (cost 12, as
// the app does), then in ONE transaction: inserts the user as ACTIVE with a verified email, assigns the
// SUPER_ADMIN role and writes an audit row. Refuses when an active SUPER_ADMIN assignment exists
// (unless --force) or when the email is already used (an existing account is never modified).
// Requires migrations and `npm run db:seed` (the SUPER_ADMIN role). The password is never printed.
// When stdin is not a terminal (pipe), the three values are read as lines, for automation/tests.

import readline from "node:readline";
import bcrypt from "bcryptjs";
import { connect, describeTarget, formatPgError } from "./lib/db.mjs";

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function createPrompter() {
    const interactive = Boolean(process.stdin.isTTY);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: interactive });
    const pending = [];
    const buffered = [];
    let closed = false;

    if (!interactive) {
        rl.on("line", (line) => (pending.length ? pending.shift()(line) : buffered.push(line)));
        rl.on("close", () => {
            closed = true;
            while (pending.length) pending.shift()(null);
        });
    }

    async function ask(question, { hidden = false } = {}) {
        if (!interactive) {
            process.stdout.write(question + (hidden ? "\n" : ""));
            if (buffered.length) return buffered.shift();
            if (closed) return null;
            return new Promise((resolve) => pending.push(resolve));
        }
        if (!hidden) {
            return new Promise((resolve) => rl.question(question, resolve));
        }
        // Hidden input: suppress echo while the answer is typed.
        return new Promise((resolve) => {
            const originalWrite = rl._writeToOutput;
            rl._writeToOutput = (text) => {
                if (text.includes(question)) originalWrite.call(rl, question);
            };
            rl.question(question, (answer) => {
                rl._writeToOutput = originalWrite;
                process.stdout.write("\n");
                resolve(answer);
            });
        });
    }

    return { ask, close: () => rl.close() };
}

async function main() {
    const args = process.argv.slice(2);
    const force = args.includes("--force");
    if (args.some((arg) => arg !== "--force")) {
        console.error("Usage: node scripts/create-super-admin.mjs [--force]");
        process.exit(2);
    }

    const client = await connect();
    const prompter = createPrompter();
    try {
        console.log(`Connected to ${await describeTarget(client)}`);

        const role = await client.query("SELECT id FROM rbac.roles WHERE code = 'SUPER_ADMIN' AND is_active");
        if (role.rowCount !== 1) {
            throw new Error("Role SUPER_ADMIN not found. Run `npm run db:migrate` and `npm run db:seed` first.");
        }
        const roleId = role.rows[0].id;

        const existing = await client.query(
            `SELECT count(*)::int AS n
             FROM rbac.user_roles AS ur
             JOIN core.users AS u ON u.id = ur.user_id
             WHERE ur.role_id = $1 AND ur.is_active AND u.status = 'ACTIVE'`,
            [roleId],
        );
        if (existing.rows[0].n > 0 && !force) {
            throw new Error(`A SUPER_ADMIN already exists (${existing.rows[0].n} active). Use --force to create another.`);
        }

        const firstName = (await prompter.ask("First name: "))?.trim();
        if (!firstName || firstName.length > 100) {
            throw new Error("First name is required (max 100 characters).");
        }
        const email = (await prompter.ask("Email: "))?.trim().toLowerCase();
        if (!email || !EMAIL_PATTERN.test(email) || email.length > 255) {
            throw new Error("A valid email address is required.");
        }
        const password = await prompter.ask("Password (hidden): ", { hidden: true });
        if (!password || password.length < MIN_PASSWORD_LENGTH) {
            throw new Error(`Password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
        }
        if (process.stdin.isTTY) {
            const confirm = await prompter.ask("Repeat password: ", { hidden: true });
            if (confirm !== password) {
                throw new Error("Passwords do not match.");
            }
        }
        prompter.close();

        const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

        await client.query("BEGIN");
        try {
            // Re-check inside the transaction (serialize concurrent runs on the role row).
            await client.query("SELECT id FROM rbac.roles WHERE id = $1 FOR UPDATE", [roleId]);
            const again = await client.query(
                "SELECT 1 FROM rbac.user_roles WHERE role_id = $1 AND is_active LIMIT 1",
                [roleId],
            );
            if (again.rowCount > 0 && !force) {
                throw new Error("A SUPER_ADMIN was created meanwhile. Use --force to create another.");
            }

            const user = await client.query(
                `INSERT INTO core.users (first_name, email, password_hash, status, email_verified_at)
                 VALUES ($1, $2, $3, 'ACTIVE', NOW())
                 ON CONFLICT ((lower((email)::text))) DO NOTHING
                 RETURNING id`,
                [firstName, email, passwordHash],
            );
            if (user.rowCount !== 1) {
                throw new Error("A user with this email already exists; it was not changed.");
            }
            const userId = user.rows[0].id;

            await client.query(
                "INSERT INTO rbac.user_roles (user_id, role_id, is_active) VALUES ($1, $2, TRUE)",
                [userId, roleId],
            );
            await client.query(
                `INSERT INTO audit.audit_logs (actor_id, action, entity_type, entity_id, new_values)
                 VALUES (NULL, 'SUPER_ADMIN_CREATED', 'core.users', $1, $2::jsonb)`,
                [userId, JSON.stringify({ email, role: "SUPER_ADMIN", source: "scripts/create-super-admin.mjs", force })],
            );
            await client.query("COMMIT");
            console.log(`Created SUPER_ADMIN user ${userId} (${email}). You can log in now.`);
        } catch (error) {
            await client.query("ROLLBACK").catch(() => {});
            throw error;
        }
    } finally {
        prompter.close();
        await client.end();
    }
}

main().catch((error) => {
    console.error(`Error: ${error.code ? formatPgError(error) : error.message}`);
    process.exit(1);
});
