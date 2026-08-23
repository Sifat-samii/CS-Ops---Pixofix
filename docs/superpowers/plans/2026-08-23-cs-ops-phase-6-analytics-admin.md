# Phase 6 — Analytics and Admin Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 2–3 complete (SLA events + rich desk data).

**Goal:** Admin analytics dashboard, notice board, re-enabled leave history.

**Architecture:** Read-only SQL aggregates in `lib/analytics/server/support-metrics.ts`. Simple `Notice` model for admin announcements.

**Tech Stack:** Same as master plan.

## Global Constraints

(Inherit from master plan. Analytics is read-only. Notices are in-app only.)

---

## Files

- Create: `prisma/migrations/…_notice/migration.sql`, `lib/analytics/server/support-metrics.ts`, `lib/notice/server/notice-service.ts`, `app/(protected)/analytics/page.tsx`, `app/(protected)/notice/page.tsx`, `app/(protected)/notice/actions.ts`, `app/components/analytics-dashboard.tsx`, `app/components/notice-banner.tsx`, `tests/integration/support-metrics.test.ts`, `tests/e2e/analytics.spec.ts`
- Modify: `prisma/schema.prisma`, `app/(protected)/[section]/page.tsx`, `app/(protected)/leave/history/page.tsx`, `lib/auth/guards.ts`, `app/components/support-desk.tsx`, `AGENTS.md`

---

### Task 1: Support metrics service

**Files:**
- Create: `lib/analytics/server/support-metrics.ts`
- Test: `tests/integration/support-metrics.test.ts`

**Interfaces:**
- `getSupportMetrics(prisma, { from: Date, to: Date })` returns:
  - `openCount`, `resolvedCount`, `breachCount`
  - `slaComplianceFirstResponse` (0–1)
  - `workVsNoiseRatio`
  - `byMailbox: { client, portal }`
  - `byCategory: Record<TicketCategory, number>`
  - `byExecutive: Array<{ userId, name, assigned, avgFirstResponseMs, breaches }>`

- [ ] **Step 1: Integration test** with seeded tickets across statuses
- [ ] **Step 2: Implement** queries with Prisma aggregates (no raw SQL unless needed)
- [ ] **Step 3: Commit** `feat: support metrics aggregation service`

---

### Task 2: Analytics dashboard UI

**Files:**
- Create: `app/(protected)/analytics/page.tsx`, `app/components/analytics-dashboard.tsx`

Replace `/analytics` coming-later:
- Date range selector (7d / 30d default)
- Stat cards + simple tables
- Loading, empty (no data in range), error states

- [ ] **Step 1: Admin-only route**
- [ ] **Step 2: Dashboard component**
- [ ] **Step 3: E2E** admin sees metrics after seed
- [ ] **Step 4: Commit** `feat: admin analytics dashboard`

---

### Task 3: Notice board

**Files:**
- Create: `Notice` model, `lib/notice/server/notice-service.ts`, notice pages/actions, `app/components/notice-banner.tsx`

```prisma
model Notice {
  id        String   @id @default(cuid())
  title     String
  body      String
  pinned    Boolean  @default(false)
  expiresAt DateTime?
  createdById String
  createdAt DateTime @default(now())
}
```

- [ ] **Step 1: Migration**
- [ ] **Step 2: Admin CRUD** at `/notice`
- [ ] **Step 3: Banner** on Support Desk for active pinned notices (both roles read)
- [ ] **Step 4: Commit** `feat: admin notice board`

---

### Task 4: Re-enable leave history

**Files:**
- Modify: `app/(protected)/leave/history/page.tsx`, `lib/auth/authorization.ts`, `app/components/app-shell.tsx` (leave nav)

Per [2026-08-17-roster-leave-attendance-design.md](../specs/2026-08-17-roster-leave-attendance-design.md):

- [ ] **Step 1: Remove** forbidden redirect for `/leave/history`
- [ ] **Step 2: Implement** history list page using existing leave service
- [ ] **Step 3: Add** nested nav link
- [ ] **Step 4: E2E** both roles can view history appropriate to role
- [ ] **Step 5: Run** `pnpm release:check`
- [ ] **Step 6: Commit** `feat: re-enable leave history`

---

## Phase 6 exit criteria

- `/analytics` shows live metrics
- `/notice` CRUD + desk banner
- `/leave/history` accessible
- `pnpm release:check` PASS
