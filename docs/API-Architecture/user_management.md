# User Management API — backlog (single company)

TASKS P6-06 / P9-03. This file is the current User Management API reference for the single-company application
(CLAUDE.md §2): there is one company, and no endpoint takes a company or tenant parameter.
The earlier multi-tenant module spec is archived at `docs/archive/user_management_multi_org_spec.md` (history only —
its responsibilities and permission ideas are reflected below; do not implement its route layout).

## Backlog: `/api/admin/users/**` endpoints to build

Sources (inventory 2026-12-12): the 28 stub route files (34 operations) of the former per-tenant user API, deleted in P6-07
(their purpose is taken from their Swagger comments; none was implemented), and the 12-endpoint list in the former
`src/app/api/admin/users/SUPER_ADMIN.txt` (deleted in P9-02) — all 12 are rows 1–5, 7–9, 13, 20, 21 and 23 below.

Rules for every endpoint below: `requirePermission(<code>)` first (codes from `db/seeds/0001_reference_data.sql`,
ARCHITECTURE.md §8), parameterized SQL, repository returns data or null, `audit()` on every write, no company/tenant id fields,
Swagger tag "User Management". "Stub exists" = a route file with an empty handler already exists under `src/app/api/admin/users/`.

| # | Endpoint | Purpose | Permission | `/api/admin/users` today |
|---|---|---|---|---|
| 1 | `GET /api/admin/users` | List users — Lists users with pagination, search, filtering, and sorting. Query: `page`, `limit`, `search`, `status`, `sortBy`, `sortOrder`. | `users.read` | **implemented** (P6-04) |
| 2 | `POST /api/admin/users` | Create a user — Creates a user account. | `users.create` | stub: returns 201, creates nothing |
| 3 | `DELETE /api/admin/users/{userId}` | Delete or deactivate a user — Deletes or deactivates a user according to the applicable policy. | `users.delete` | stub exists (empty handler) |
| 4 | `GET /api/admin/users/{userId}` | Get user details — Retrieves complete details for a user. | `users.read` | stub exists (empty handler) |
| 5 | `PATCH /api/admin/users/{userId}` | Update user information — Updates basic information for a user. | `users.update` | stub exists (empty handler) |
| 6 | `POST /api/admin/users/{userId}/activate` | Activate a user — Activates a user account when permitted. | `users.activate` | — |
| 7 | `GET /api/admin/users/{userId}/activation-status` | Get user activation status — Retrieves account activation status for a user. | `users.read` | stub exists (empty handler) |
| 8 | `GET /api/admin/users/{userId}/activity` | Get user activity summary — Retrieves the activity summary for a user. | `users.activity.read` | stub exists (empty handler) |
| 9 | `GET /api/admin/users/{userId}/audit-logs` | Get user audit history — Retrieves audit records associated with a user. | `users.audit.read` | stub exists (empty handler) |
| 10 | `DELETE /api/admin/users/{userId}/avatar` | Remove user avatar — Removes the profile avatar for a user. | `users.profile.update` | — |
| 11 | `PUT /api/admin/users/{userId}/avatar` | Upload or replace user avatar — Uploads or replaces the profile avatar for a user. | `users.profile.update` | — |
| 12 | `POST /api/admin/users/{userId}/disable` | Disable a user — Permanently or administratively disables a user account. | `users.disable` | — |
| 13 | `POST /api/admin/users/{userId}/password-reset` | Initiate user password reset — Starts a password reset for a user. Administrators cannot view or directly set a user's password. | `users.password.reset` | stub exists (empty handler) |
| 14 | `GET /api/admin/users/{userId}/password-status` | Get user password setup status — Retrieves password setup or reset status for a user. Does not expose password data. | `users.read` | — |
| 15 | `GET /api/admin/users/{userId}/profile` | Get user profile — Retrieves profile information for a user. | `users.profile.read` | — |
| 16 | `PATCH /api/admin/users/{userId}/profile` | Update user profile — Updates profile information for a user. | `users.profile.update` | — |
| 17 | `POST /api/admin/users/{userId}/resend-verification` | Resend user verification email — Resends the verification email for a user account. | `users.email.resend` | — |
| 18 | `GET /api/admin/users/{userId}/security` | Get user security overview — Retrieves the user's login status and security indicators. | `users.read` | — |
| 19 | `POST /api/admin/users/{userId}/send-setup-email` | Send account setup email — Sends the initial account setup email to a user. | `users.email.resend` | — |
| 20 | `DELETE /api/admin/users/{userId}/sessions` | Revoke all user sessions — Revokes all active sessions for a user. | `users.sessions.revoke` | stub exists (empty handler) |
| 21 | `GET /api/admin/users/{userId}/sessions` | List user sessions — Retrieves active and historical sessions for a user. | `users.sessions.read` | stub exists (empty handler) |
| 22 | `DELETE /api/admin/users/{userId}/sessions/{sessionId}` | Revoke a user session — Revokes a specific session belonging to a user. | `users.sessions.revoke` | — |
| 23 | `PATCH /api/admin/users/{userId}/status` | Change user status — Updates the account status of a user. | `users.status.update` | stub exists (empty handler) |
| 24 | `POST /api/admin/users/{userId}/suspend` | Suspend a user — Temporarily suspends a user account. | `users.suspend` | — |
| 25 | `POST /api/admin/users/{userId}/unlock` | Unlock a user account — Unlocks a locked user account. | `users.unlock` | — |
| 26 | `POST /api/admin/users/bulk` | Create multiple users — Creates multiple user accounts. | `users.create ¹` | — |
| 27 | `POST /api/admin/users/bulk-status` | Change status for multiple users — Changes account status for multiple users. | `users.status.update` | — |
| 28 | `POST /api/admin/users/export` | Generate a user export — Starts generating an export of users. | `users.export` | — |
| 29 | `GET /api/admin/users/export/{exportId}` | Get user export job status — Retrieves the status of a user export job. | `users.export` | — |
| 30 | `GET /api/admin/users/export/{exportId}/download` | Download a user export — Downloads the generated file for a user export. | `users.export` | — |
| 31 | `POST /api/admin/users/import` | Start a bulk user import — Starts an asynchronous import of user records. | `users.create ¹` | — |
| 32 | `GET /api/admin/users/import/{jobId}` | Get user import job status — Retrieves the status of a user import job. | `users.create ¹` | — |
| 33 | `GET /api/admin/users/import/{jobId}/errors` | Get user import job errors — Retrieves validation errors or failure details for a user import job. | `users.create ¹` | — |
| 34 | `POST /api/admin/users/validate` | Validate user import data — Validates CSV or Excel user import data without starting an import. | `users.create ¹` | — |

¹ No `users.import` / `users.bulk` code exists in the seed; `users.create` is the proposal. Add a dedicated code to the seed if import must be grantable separately.

### Notes for implementation
- `activation-status`, `password-status` and `security` are read-only views of the same `core.users` row (status, `email_verified_at`, `failed_login_attempts`, `locked_until`, `last_login_at`); consider one `GET /api/admin/users/{userId}/security` instead of three.
- `activate`, `suspend`, `disable`, `unlock` overlap with `PATCH /{userId}/status`; keep the specific actions (separate permission codes) and make `status` SUPER_ADMIN-only, or drop it.
- Import/export are asynchronous jobs: there are no job tables yet; a migration must add them before the import/export endpoints can be built.
- Avatar upload needs a storage decision (no file storage exists).
- Sessions: `auth.sessions` already has `revoked_at`; revoking must also be audited.
- The former per-tenant `API_ARCHITECTURE.txt` notes were deleted with P6-07; nothing in them went beyond this list.
