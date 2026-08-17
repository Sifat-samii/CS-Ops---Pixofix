# Company Holiday Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an Admin create a company holiday (date + name) on Balance + Holidays and treat that date as a non-working day.

**Architecture:** Prisma `CompanyHoliday` plus catalog PH merge. Domain validation in `lib/leave/domain/holidays.ts`. Create in `leave-service`. Roster assign rejects; leave day counts skip; attendance board shows a banner and no AUTO rows.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, Vitest, Playwright.

## Global Constraints

- Roles remain `ADMIN` and `CS_EXECUTIVE` only.
- Authorization on the server; hiding UI is not authorization.
- Public holidays stay in `BANGLADESH_HOLIDAYS`; no generic `HrEvent` table.
- No edit/delete, no new attendance status.
- `pnpm release:check` must pass.

## Files

- Modify: `lib/leave/domain/holidays.ts`, `lib/leave/domain/display.ts`, `lib/leave/domain/fiscal-year.ts`, `lib/leave/server/leave-service.ts`
- Modify: `lib/roster/domain/errors.ts`, `lib/roster/server/roster-service.ts`
- Modify: `lib/attendance/server/attendance-service.ts`
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260817050000_company_holiday/migration.sql`
- Modify: `app/(protected)/leave/actions.ts`, `app/components/leave-balances.tsx`
- Create: `app/components/create-holiday-button.tsx`
- Modify: `app/components/roster-board.tsx`, `app/components/attendance-board.tsx`, `app/components/leave-requests.tsx`, `app/components/leave-history.tsx`
- Modify: leave request/history pages, tests, `AGENTS.md`, specs

---

### Task 1: Domain

- [x] Failing unit tests: CH merge, name validation, public-date clash helper, leave day count skip, overlapping used-days skip
- [x] Implement domain helpers until tests pass

### Task 2: Schema + create service

- [x] `CompanyHoliday` model and migration
- [x] Failing integration tests: create, duplicate, PH clash, roster clash, executive rejected, roster assign rejected, attendance empty, leave used-days skip
- [x] Implement `createCompanyHoliday` and wire list/assign/attendance

### Task 3: UI

- [x] Create holiday button + modal; CH badge
- [x] Roster drop block; attendance banner
- [x] Leave list day counts skip company dates

### Task 4: Docs, e2e, release check

- [x] E2E: Admin sees Create holiday
- [x] Mark spec implemented; update AGENTS.md
- [x] `pnpm release:check`
