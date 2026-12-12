# SecureGate

SecureGate (`smart_gate_monitoring`) is the admin dashboard for a company's physical access control:
gates and ESP32 gate devices (over MQTT), employees, visitors, credentials and access logs, plus user,
role and permission management.

It is a **single-company** application. The company that runs the system is described by one company
profile (`core.company_profile`, edited under **System Settings**); there are no organizations or tenants.
Access is controlled by roles and permission codes: `SUPER_ADMIN` (system owner), `ADMIN` (day-to-day
manager) and operational roles such as `GUARD` or `SUPERVISOR`. Each user has at most one active role.

Rules for contributors (and AI agents) are in [`CLAUDE.md`](CLAUDE.md); design and decisions in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), database in [`docs/DATABASE.md`](docs/DATABASE.md),
tests in [`docs/TESTING.md`](docs/TESTING.md).

## Requirements

- Node.js 20 or newer, npm
- PostgreSQL 16 (the `pgcrypto` extension is created by the first migration)
- An SMTP account for emails (password reset, invitations)
- Optional: an MQTT broker for gate devices (`/gate-control`)

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Redux Toolkit, `pg` with raw SQL (no
ORM), JWT (`jose`) plus database sessions, Vitest.

## 1. Install

```bash
npm ci
```

## 2. Configure the environment

```bash
cp .env.example .env.local
```

Fill in `.env.local` (never commit it). Every variable is described in `.env.example`. At minimum:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. URL-encode special characters in the password (`@` → `%40`). |
| `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` | Access-token signing and checks. Use a long random secret (`openssl rand -base64 48`). |
| `SMTP_*`, `EMAIL_FROM` | Outgoing email. |
| `MQTT_BROKER_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD` | Gate device broker (only needed for gate control). |
| `APP_URL`, `NEXT_PUBLIC_APP_URL`, `APP_NAME`, `NEXT_PUBLIC_APP_NAME` | Links in emails, Swagger server URL, product name. |

The database scripts read `DATABASE_URL` from the environment, then `.env.local`, then `.env`.

## 3. Create the database schema

Create an empty database, then apply the migrations in `db/migrations/`:

```bash
createdb secure_gate_control          # or: psql -d postgres -c "CREATE DATABASE secure_gate_control"
npm run db:migrate                    # applies 0000 … 0004, then STOPS at 0005 on an empty database (see below)
npm run db:seed                       # step 4: creates the company profile and the reference data
npm run db:migrate                    # applies 0005_single_org_contract
npm run db:migrate:status             # expect: 6 applied, 0 pending
```

On a brand-new database the first `db:migrate` ends with
`0005 aborted: core.company_profile has 0 rows` — expected: 0005 refuses to run until the company profile
exists, and on an empty database only the seed creates it. 0005 is rolled back completely; run the seed,
then `db:migrate` again. (Open item: TASKS P9-03 — make 0005 accept an empty install.)

Each migration runs in its own transaction and is recorded in `public.schema_migrations`. The schema is
defined only by `db/migrations/`; files in `docs/archive/` are history.

> Existing database created before the migration tooling? Run
> `node scripts/migrate.mjs --mark-applied 0000_baseline.sql` once, then `npm run db:migrate`.
> Production upgrades: follow the runbook in `CHANGELOG.md` → "Deployment notes".

## 4. Load reference data

`npm run db:seed` (already run in step 3 on a new database).

Idempotent (safe to run again). Creates the company profile if missing, the modules, the permission
codes (`<module>.<action>`, listed in `docs/ARCHITECTURE.md` §8), the roles `SUPER_ADMIN`, `ADMIN`,
`SUPERVISOR`, `GUARD`, `DATA_ENTRY_OPERATOR` and their default permissions. Update the company name, logo
and time zone afterwards in **System Settings**.

## 5. Create the first SUPER_ADMIN

```bash
npm run db:create-super-admin         # node scripts/create-super-admin.mjs
```

Asks for first name, email and password (hidden, asked twice), creates an active, verified user with the
`SUPER_ADMIN` role in one transaction and writes an audit row. It refuses if a SUPER_ADMIN already exists
(`-- --force` to add another) or if the email is taken. The password is never printed or stored in plain text.

## 6. Run

```bash
npm run dev                           # http://localhost:3000 → /login
```

Log in with the account from step 5. API documentation: `/api-docs` (public in development; requires a login in production).

Production build: `npm run build` then `npm start`.

## 7. Tests

| Command | What |
|---|---|
| `npm test` | Unit tests (Vitest, `tests/unit/**`). Set `AUTHZ_TEST_DATABASE_URL` to a **test** database to also run the database-backed permission tests. |
| `npm run smoke` | API smoke tests against a running dev server (`-- --only S,A,R,C` for groups, `-- --list` for case IDs). Needs a seeded test database with one login per role. |
| `npx tsc --noEmit`, `npm run lint` | Type check and lint. |

Test database with dev users (never on production):

```bash
cp .env.test.example .env.test        # test DATABASE_URL + one TEST_* login per role
set -a; . ./.env.test; set +a
npm run db:migrate && npm run db:seed
npm run db:seed:dev-users:generate    # writes db/seeds/0002_dev_users.sql (bcrypt hashes; gitignored)
npm run db:seed:dev                   # loads it (refused when NODE_ENV=production)
npm run dev                           # in another terminal, with the same environment
npm run smoke
```

Details and every test case: [`docs/TESTING.md`](docs/TESTING.md).

## Project layout

```
src/app/(auth)/                      login, password reset, email verification pages
src/app/(dashboard)/(operations)/    dashboard, gate control, live monitoring, …
src/app/(dashboard)/(admin)/         system settings, users, roles & permissions, …
src/app/(dashboard)/(account)/       my profile, change password, my sessions
src/app/api/                         API routes (auth, company, admin/users, rbac, led, …)
src/lib/auth/                        JWT, sessions, permission checks (authorize.ts)
src/lib/db/client.ts                 PostgreSQL pool
src/proxy.ts                         page guard (everything private except the login pages)
db/migrations/, db/seeds/, db/checks/ schema, reference data, read-only data checks
scripts/                             migrate, seed, create-super-admin, smoke, capture-baseline
docs/                                architecture, database, plan, tasks, testing, archive
```
