# Phase 2 — Operations Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisite: [2026-08-23-cs-ops-completion.md](./2026-08-23-cs-ops-completion.md) Phase 1 complete.

**Goal:** Proactive SLA breach detection, in-app notifications, and ticket presence — without any automated client email.

**Architecture:** Extend `worker.ts` with scheduled ticks. New `lib/notifications/` and `lib/tickets/server/sla-worker.ts`. Reuse existing `Notification`, `SlaEvent`, `TicketPresence` Prisma models.

**Tech Stack:** Same as master plan. Poll-based UI (10s bell, 5s desk) — no SSE.

## Global Constraints

(Inherit all constraints from [2026-08-23-cs-ops-completion.md](./2026-08-23-cs-ops-completion.md) Global Constraints.)

---

## Files

- Create: `lib/tickets/domain/sla-display.ts`, `lib/tickets/server/sla-worker.ts`, `lib/notifications/server/notification-service.ts`, `lib/notifications/domain/dedupe-keys.ts`, `app/(protected)/notifications/page.tsx`, `app/(protected)/notifications/actions.ts`, `app/components/notifications-bell.tsx`, `app/components/ticket-presence-banner.tsx`, `tests/unit/sla-display.test.ts`, `tests/integration/sla-worker.test.ts`, `tests/integration/notifications.test.ts`
- Modify: `worker.ts`, `lib/tickets/server/ticket-service.ts`, `lib/tickets/server/assignment-service.ts`, `lib/tickets/server/presenters.ts`, `app/api/presence/route.ts`, `lib/tickets/server/presence.ts`, `app/components/app-shell.tsx`, `app/(protected)/[section]/page.tsx`, `lib/auth/authorization.ts`, `app/components/workspace-pages.tsx`, `tests/e2e/workspace.spec.ts`

---

### Task 1: SLA display states (4-state UI helper)

**Files:**
- Create: `lib/tickets/domain/sla-display.ts`
- Test: `tests/unit/sla-display.test.ts`

**Interfaces:**
- Produces: `slaDisplayState(input: { dueAt: Date; now: Date; startedAt: Date; breached: boolean }): "healthy" | "warning" | "critical" | "breached"`

Thresholds (from SQL plan): healthy >50% remaining; warning 25–50%; critical <25%; breached past due.

- [ ] **Step 1: Write failing test** with fixed dates for each band
- [ ] **Step 2: Run** `pnpm test tests/unit/sla-display.test.ts` — FAIL
- [ ] **Step 3: Implement** `slaDisplayState`
- [ ] **Step 4: Run test** — PASS
- [ ] **Step 5: Commit** `feat: add SLA display state helper`

---

### Task 2: SLA breach worker

**Files:**
- Create: `lib/tickets/server/sla-worker.ts`
- Test: `tests/integration/sla-worker.test.ts`
- Modify: `worker.ts`

**Interfaces:**
- Produces: `processSlaBreaches(prisma: PrismaClient, now?: Date): Promise<number>` — returns count of new breaches recorded

Logic:
- Select tickets where `actionable=true`, status not `CLOSED`, and (`firstResponseDueAt < now && !firstRespondedAt`) or (`resolutionDueAt < now && !resolvedAt`)
- Skip if `SlaEvent` already exists for same `kind` + `ticketId`
- Insert `SlaEvent` with kind `FIRST_RESPONSE_BREACH` or `RESOLUTION_BREACH`

- [ ] **Step 1: Write failing integration test** with ticket past due, expect one `SlaEvent`
- [ ] **Step 2: Run** `pnpm test:integration tests/integration/sla-worker.test.ts` — FAIL
- [ ] **Step 3: Implement** `processSlaBreaches`
- [ ] **Step 4: Wire** `worker.ts` — call every 5 minutes alongside email poll
- [ ] **Step 5: Run test** — PASS
- [ ] **Step 6: Commit** `feat: scheduled SLA breach worker`

---

### Task 3: Notification service (in-app only)

**Files:**
- Create: `lib/notifications/server/notification-service.ts`, `lib/notifications/domain/dedupe-keys.ts`
- Test: `tests/integration/notifications.test.ts`

**Interfaces:**
- Produces:
  - `notifyUser(prisma, { userId, ticketId?, title, body, dedupeKey })` — upsert or skip if dedupeKey exists in last 24h (store dedupeKey in `body` prefix or add optional `dedupeKey` column via migration)
  - `listNotifications(prisma, userId, { unreadOnly? })`
  - `markNotificationRead(prisma, { userId, notificationId })`

Triggers to wire (same transaction as source event when possible):
- `createTicketAssignment` → assignee
- Customer inbound on assigned ticket → assignee (in `ingestInboundEmail` existing-ticket branch)
- `processSlaBreaches` → assignee + all ADMIN
- Status reopen via customer reply → assignee

**No email notifications to clients or executives in this phase.**

- [ ] **Step 1: Add Prisma migration** if `Notification.dedupeKey String? @unique` needed
- [ ] **Step 2: Write failing test** — assign ticket creates notification for assignee
- [ ] **Step 3: Implement** notification-service + wire assign hook in `assignment-service.ts`
- [ ] **Step 4: Wire** ingest + sla-worker hooks
- [ ] **Step 5: Run** `pnpm test:integration tests/integration/notifications.test.ts` — PASS
- [ ] **Step 6: Commit** `feat: in-app notification service`

---

### Task 4: Notifications page + header bell

**Files:**
- Create: `app/(protected)/notifications/page.tsx`, `app/(protected)/notifications/actions.ts`, `app/components/notifications-bell.tsx`
- Modify: `app/components/app-shell.tsx`, `lib/auth/authorization.ts`

- [ ] **Step 1: Add route** `/notifications` for both roles (update authorization map)
- [ ] **Step 2: Build page** — list, empty, loading, error, mark-read action
- [ ] **Step 3: Bell component** — poll `/api/notifications/unread-count` every 10s (create route mirroring messages pattern)
- [ ] **Step 4: E2E** — assign ticket → bell count increases
- [ ] **Step 5: Commit** `feat: notifications page and header bell`

---

### Task 5: Ticket presence banners

**Files:**
- Create: `app/components/ticket-presence-banner.tsx`
- Modify: `app/api/presence/route.ts`, `lib/tickets/server/presence.ts`, `app/components/workspace-pages.tsx`, `app/components/ticket-forms.tsx`

**Interfaces:**
- Consumes: existing `listTicketPresence`, heartbeat POST
- Produces: banner lines; disable **Send** when another user has `REPLYING` state <20s old

- [ ] **Step 1: Integration test** — two users, second sees REPLYING banner
- [ ] **Step 2: Implement heartbeat** on ticket detail mount + typing in reply textarea
- [ ] **Step 3: Render banner** in `TicketDetailView`
- [ ] **Step 4: Disable Send** with tooltip when blocked
- [ ] **Step 5: E2E presence spec**
- [ ] **Step 6: Run** `pnpm release:check`
- [ ] **Step 7: Commit** `feat: ticket presence banners and reply collision UX`

---

## Phase 2 exit criteria

- SLA breach worker creates deduplicated events
- Assign / inbound / breach create in-app notifications
- Bell + `/notifications` work for ADMIN and CS_EXECUTIVE
- Presence banner on ticket detail
- `pnpm release:check` PASS
