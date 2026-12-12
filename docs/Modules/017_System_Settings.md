# 017 — System Settings

Page: `/system-settings` (sidebar "System Settings", route group `(admin)`; the admin layout lets in
`SUPER_ADMIN` and `ADMIN`). Replaces the former "Organization Management" module (009), which was removed
when the application became single-company (TASKS P6–P8, CLAUDE.md §2).

## Company

There is exactly **one** company: the one that runs the system (seed: "Indian Force Security Services",
code `IFSS-GROUP-00001`). It is not selected or switched; it is read.

| Item | Where |
|---|---|
| Data | `core.company_profile` — single row: `name`, `code`, `description`, `legal_name`, `email`, `phone`, `address` (JSON: `line1`, `line2`, `city`, `state`, `postalCode`, `country` — keys used by the UI), `timezone` (default `Asia/Kolkata`, D12), `logo_url`, `updated_at`, `updated_by` |
| Read | `GET /api/company` — any logged-in user. Also returned as `company { name, logoUrl }` by `GET /api/auth/me` |
| Update | `PATCH /api/company` — permission `company.update` (SUPER_ADMIN by default). Body: only the fields that change; at least one; unknown fields are refused (400). Audit action `COMPANY_PROFILE_UPDATED` |
| Statistics | `GET /api/company/statistics` — permission `users.read`; user counts by account status |
| UI | Tab "Company profile": identity, contact, address, time zone (validated IANA name), logo URL. Read-only (badge + disabled fields) without `company.update` |
| Display | The sidebar header shows the company name and logo (`logo_url`), falling back to `NEXT_PUBLIC_APP_NAME` when no profile row exists |

Grouping **inside** the company (buildings, gates, departments) is real business structure and belongs to
those modules; restricting a user to part of the company uses `rbac.user_data_scopes`, never a company id.

## Application settings

| Item | Where |
|---|---|
| Data | `core.app_settings` — key/value rows (`setting_key` up to 150 chars, `setting_value` JSON) |
| Read | `GET /api/company/settings` — permission `settings.read` (SUPER_ADMIN, ADMIN) |
| Write | `PUT /api/company/settings` with `{ setting_key, setting_value }` — permission `settings.update` (SUPER_ADMIN by default); insert or replace; audit action `APP_SETTING_UPDATED` |
| Delete | not available (no endpoint yet) |
| UI | Tab "Settings": searchable key list and JSON editor; "Add setting" and "Save" only with `settings.update`; a notice instead of the list without `settings.read` |

Edit controls follow the user's permission codes from `GET /api/auth/me` (`permissions`, `is_super_admin`);
every route checks the permission again on the server.

## Tests

Smoke C-01…C-04 and C-06 (`npm run smoke -- --only C`), manual checks M-01, M-02, M-07 (`docs/TESTING.md`).
