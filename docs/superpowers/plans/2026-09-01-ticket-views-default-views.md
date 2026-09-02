# Ticket Views default views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the approved system views, per-role rail order, Ticket Views chrome without the Views kicker, and an Admin-only Noise emails section.

**Architecture:** Extend `TicketViewConditions` / `TicketListFilter` / `buildTicketListWhere` with `createdWithinHours`, `firstTicketClientDays` (resolved to first work ticket ids), and `releasedUnassigned`. System views stay code constants. `listTicketViews` orders by role and appends Noise after custom views. UI splits the rail by `railGroup`.

**Tech Stack:** Next.js App Router, Prisma, Vitest, Playwright.

## Global Constraints

- `CLIENT_SUPPORT` on every Views query.
- Work views stay `WORK_ONLY`. Noise emails is the only `NOISE_ONLY` system view.
- Executives stay assignment-scoped (`ME` / `FOLLOWING`). No Unassigned peek.
- Do not expose new condition fields on Manage. Do not change ingest/classify.
- No new Ticket columns. Rolling clocks from `now` (12h, 30×24h).

---

### Task 1: View conditions and system catalog

**Files:** `lib/tickets/domain/views.ts`, `tests/unit/ticket-view-conditions.test.ts`

- [ ] Failing unit tests for new conditions, reserved slugs, rail order, executive ME rewrite
- [ ] Implement conditions + `SYSTEM_TICKET_VIEWS` + `orderedSystemViewsForRole` + `systemViewConditionsForRole`

### Task 2: List where + view service

**Files:** `lib/tickets/server/ticket-service.ts`, `lib/tickets/server/view-service.ts`, `tests/integration/ticket-views.test.ts`

- [ ] `createdAtGte`, `releasedUnassigned`, `ticketIds`, first-ticket id helper
- [ ] Per-role list order, `railGroup`, executive ALL→ME, materialize first-ticket ids
- [ ] Integration membership tests

### Task 3: Rail chrome, Noise badge, docs

**Files:** `app/components/ticket-views-rail.tsx`, `ticket-table.tsx`, `ticket-detail-workspace.tsx`, `ticket-views-manager.tsx`, `(views)/page.tsx`, specs, `AGENTS.md`, unit chrome + e2e

- [ ] Drop Views kicker; Noise section; Noise badge on list + detail
- [ ] Docs + `pnpm release:check`
