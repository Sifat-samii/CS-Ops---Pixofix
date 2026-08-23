# Phase 6 — Analytics and Admin Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 2–3 (SLA events + desk data) and Phase 5 complete.

**Goal:** Admin analytics dashboard, notice board, re-enable leave history.

**Architecture:** Read-only aggregates in `lib/analytics/server/support-metrics.ts`. `Notice` model for in-app announcements. Leave history page already exists; restore authorization.

**Tech Stack:** Same as master plan.

## Global Constraints

Inherit master plan. Analytics is read-only. Notices are in-app only (no email). Human-only client mail unchanged.

## Files

- Create: Prisma `Notice` + migration, `lib/analytics/server/support-metrics.ts`, `lib/notice/server/notice-service.ts`, `app/(protected)/analytics/page.tsx`, `app/(protected)/notice/page.tsx`, `app/(protected)/notice/actions.ts`, `app/components/analytics-dashboard.tsx`, `app/components/notice-banner.tsx`, `tests/integration/support-metrics.test.ts`, `tests/e2e/analytics.spec.ts`
- Modify: `prisma/schema.prisma`, `app/(protected)/[section]/page.tsx` (stop ComingLater for analytics/notice once dedicated pages exist), `lib/auth/authorization.ts` (`/leave/history` currently `[]` — restore `BOTH_ROLES`), `app/components/support-desk.tsx` (banner), nested Leave nav, `AGENTS.md`
- Existing leave history: `app/(protected)/leave/history/page.tsx`, `listLeaveHistory` in `lib/leave/server/leave-service.ts`, `app/components/leave-history.tsx`

---

### Task 1: Support metrics service

**Produces:** `getSupportMetrics(prisma, { from: Date, to: Date })`:

- `openCount` — tickets with status not in RESOLVED, CLOSED
- `resolvedCount` — resolvedAt in range
- `breachCount` — SlaEvent (or existing SLA tables) in range
- `slaComplianceFirstResponse` 0–1
- `workVsNoiseRatio` — actionable vs not
- `byMailbox: { client, portal }` using mailbox purpose helper
- `byCategory: Record<TicketCategory, number>`
- `byExecutive: Array<{ userId, name, assigned, avgFirstResponseMs, breaches }>`

- [ ] Integration test with seeded tickets (PGlite, same harness as tickets tests)
- [ ] Implement Prisma aggregates (no raw SQL unless required)
- [ ] Commit `feat: support metrics aggregation service`

---

### Task 2: Analytics dashboard

Replace `/analytics` ComingLater.

- Admin-only (`requiredRolesForPath("/analytics")` is already ADMIN)
- Range chips 7d / 30d
- Stat cards + tables
- Loading, empty (no tickets in range), error

- [ ] Page + `analytics-dashboard.tsx`
- [ ] E2E admin sees dashboard
- [ ] Commit `feat: admin analytics dashboard`

---

### Task 3: Notice board

```prisma
model Notice {
  id          String    @id @default(cuid())
  title       String
  body        String
  pinned      Boolean   @default(false)
  expiresAt   DateTime?
  createdById String
  createdAt   DateTime  @default(now())
  createdBy   User      @relation(...)
}
```

- Admin CRUD `/notice`
- Both roles: read active notices (not expired)
- Pinned banner on Support Desk (`support-desk.tsx`)
- Loading/empty/error

- [ ] Migration + service + UI
- [ ] Commit `feat: admin notice board`

---

### Task 4: Re-enable leave history

In `lib/auth/authorization.ts`, `/leave/history` currently returns `[]` (forbidden). Change to `BOTH_ROLES`. Add nested Leave nav link (hidden today). Page and `listLeaveHistory` already scope executives to `userId: user.id`.

- [ ] Unit test `requiredRolesForPath("/leave/history")` includes both roles
- [ ] Nav link in authorization nav config
- [ ] E2E both roles can open history (executive sees own rows)
- [ ] `pnpm release:check`
- [ ] Commit `feat: re-enable leave history`

## Exit criteria

- `/analytics` live metrics
- `/notice` CRUD + desk banner
- `/leave/history` authorized
- `pnpm release:check` PASS
