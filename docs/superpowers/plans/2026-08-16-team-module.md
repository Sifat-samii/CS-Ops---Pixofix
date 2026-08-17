# Team Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Admin Team module (directory, profile, account admin) against `docs/superpowers/specs/2026-08-16-team-module-design.md`.

**Architecture:** Extend Prisma `User` with optional unique `email` and optional `phone`. Domain guards in `lib/team/domain`. Prisma writes in `lib/team/server`. Admin-only App Router pages and server actions. Nested Team nav. Legacy `/employee` redirects.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, Auth.js, Zod, Vitest, Playwright.

## Global Constraints

- Roles remain `ADMIN` and `CS_EXECUTIVE` only.
- Authorization on the server; hiding UI is not authorization.
- Passwords hashed Argon2id (`memoryCost` 65536, `timeCost` 3, `parallelism` 4); never logged or returned.
- Additive schema only; no User deletes; employeeId immutable.
- Loading, empty, error, disabled/in-progress on every Team screen.
- `pnpm release:check` must pass.

## Files

- Create: `lib/team/domain/errors.ts`, `lib/team/domain/contact.ts`, `lib/team/domain/account-guards.ts`
- Create: `lib/team/server/team-service.ts`, `lib/team/server/presenters.ts`
- Create: `app/(protected)/team/**`, `app/(protected)/team/actions.ts`
- Create: `app/components/team-directory.tsx`, `app/components/team-profile.tsx`, `app/components/team-user-management.tsx`
- Create: `prisma/migrations/20260816140000_team_contact_fields/migration.sql`
- Create: `tests/unit/team-domain.test.ts`, `tests/integration/team.test.ts`
- Modify: `prisma/schema.prisma`, `lib/auth/authorization.ts`, `lib/auth/password.ts`, `proxy.ts`, `next.config.ts`, `app/components/app-shell.tsx`, `app/(protected)/[section]/page.tsx`, `tests/unit/authorization.test.ts`, `tests/e2e/workspace.spec.ts`, `AGENTS.md`

---

### Task 1: Domain validation and account guards

**Files:** `tests/unit/team-domain.test.ts`, `lib/team/domain/*`

- [ ] Write failing unit tests for email/phone normalize, employee ID, self-target, last-Admin disable/demote
- [ ] Implement domain modules until tests pass

### Task 2: Authorization and redirects

**Files:** `lib/auth/authorization.ts`, `proxy.ts`, `next.config.ts`, `tests/unit/authorization.test.ts`

- [ ] Fail tests for `/team` Admin-only nested paths and Team nav children
- [ ] Implement path matrix, nested nav types, proxy matcher, `/employee` redirects

### Task 3: Schema + team service

**Files:** Prisma schema/migration, `lib/team/server/*`, `lib/auth/password.ts`, `tests/integration/team.test.ts`

- [ ] Add `email` / `phone`; write failing integration tests from the spec
- [ ] Implement `listTeamMembers`, `getTeamMember`, `updateTeamProfile`, `createTeamUser`, `changeTeamRole`, `resetTeamPassword`, `setTeamAccountStatus`

### Task 4: Pages, actions, UI

**Files:** `app/(protected)/team/**`, components, app-shell nested Team

- [ ] Directory, profile (view/edit), user-management (add, role, reset, enable/disable)
- [ ] Loading/empty/error/pending states

### Task 5: E2E, docs, release check

- [ ] Admin Profile + User Management; executive forbidden
- [ ] Update `AGENTS.md` routes/gaps
- [ ] `pnpm release:check`
