# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Newest first. Reference TASKS IDs.

## [Unreleased]

### Added
- Documentation for the single-organization conversion: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/PLAN.md`, `docs/TASKS.md`, `docs/TESTING.md`, this changelog. No application code or database changes yet.
- P0-01/P0-03/P0-06: `baseline` commit; `.gitignore` now keeps `.env.example` and ignores `backups/` and nested `node_modules`; `.env.example` with all 18 env vars (placeholders); baseline check results recorded in `docs/TASKS.md` Notes (tsc 11 errors, lint 12 errors/57 warnings, build fails on SQL pasted in `api/admin/users/route.ts`).
