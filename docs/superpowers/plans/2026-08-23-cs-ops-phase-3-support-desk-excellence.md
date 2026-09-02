# Phase 3 — Support Desk Excellence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phase 1–2 complete.

**Goal:** Industry-grade agent workspace — intelligent desk, optional board view, self-assign, templates v2, activity timeline, restored Ticket Management.

**Architecture:** Extend Support Desk query params (`layout=table|board`). Add `ON_HOLD` status via migration. New `TicketReadCursor` for unread inbound. Admin template CRUD.

**Tech Stack:** Same as master plan.

## Global Constraints

(Inherit from master plan. Board drag must validate via `canTransition` server-side.)

---

## Files

- Create: `prisma/migrations/…_on_hold_status/migration.sql`, `lib/tickets/domain/read-cursor.ts`, `lib/tickets/server/ticket-activity.ts`, `app/components/support-desk-board.tsx`, `app/components/ticket-management.tsx`, `app/(protected)/workspace/templates/page.tsx` (or admin section), `tests/unit/ticket-status-on-hold.test.ts`, `tests/integration/take-ticket.test.ts`
- Modify: `prisma/schema.prisma`, `lib/tickets/domain/status.ts`, `lib/tickets/server/ticket-service.ts`, `lib/tickets/server/presenters.ts`, `app/components/support-desk.tsx`, `app/components/ticket-table.tsx`, `app/components/ticket-forms.tsx`, `app/(protected)/tickets/actions.ts`, `app/(protected)/workspace/[section]/page.tsx`, `tests/e2e/workspace.spec.ts`

---

### Task 1: ON_HOLD status

**Files:**
- Modify: `prisma/schema.prisma`, `lib/tickets/domain/status.ts`
- Test: `tests/unit/ticket-status-on-hold.test.ts`

- [ ] **Step 1: Migration** — add `ON_HOLD` to `TicketStatus` enum
- [ ] **Step 2: Update** `ALLOWED_TRANSITIONS` — e.g. `IN_PROGRESS` ↔ `ON_HOLD`, `OPEN` → `ON_HOLD`
- [ ] **Step 3: Unit tests** for new transitions
- [ ] **Step 4: Add ON_HOLD to status forms and filters**
- [ ] **Step 5: Commit** `feat: add ON_HOLD ticket status`

---

### Task 2: Ticket read cursor (unread inbound)

**Files:**
- Create: `TicketReadCursor` model (`userId`, `ticketId`, `lastReadAt`), `lib/tickets/domain/read-cursor.ts`
- Modify: `ticket-service.ts`, `presenters.ts`

- [ ] **Step 1: Migration** for `TicketReadCursor`
- [ ] **Step 2: `markTicketRead(prisma, { userId, ticketId })`** — call on ticket detail load
- [ ] **Step 3: `hasUnreadInbound(ticket, cursor)`** — latest INBOUND `sentAt` > cursor
- [ ] **Step 4: Integration test**
- [ ] **Step 5: Commit** `feat: per-user ticket read cursor`

---

### Task 3: Intelligent desk rows

**Files:**
- Modify: `presenters.ts`, `ticket-table.tsx`, workspace list query to include latest `AiInsight.summary`, message count

Extend `TicketRow`:
- `aiSummary: string | null`
- `slaState: "healthy" | "warning" | "critical" | "breached"` (Phase 2 helper)
- `unreadInbound: boolean`
- `messageCount: number`
- `needsFirstResponse: boolean` (Phase 1)

- [ ] **Step 1: Unit test presenter output**
- [ ] **Step 2: Implement presenter changes**
- [ ] **Step 3: Update table columns** — compact chips, no layout shift
- [ ] **Step 4: Commit** `feat: intelligent support desk rows`

---

### Task 4: Board view toggle

**Files:**
- Create: `app/components/support-desk-board.tsx`
- Modify: `support-desk.tsx`, `app/(protected)/workspace/[section]/page.tsx`

Columns: `NEW+OPEN` | `IN_PROGRESS` | `PENDING_CUSTOMER` | `ON_HOLD`

- [ ] **Step 1: `changeStatusFromBoardAction`** — validates `canTransition`, returns error for invalid drag
- [ ] **Step 2: Board component** with drag-drop (HTML5 or minimal lib already in repo)
- [ ] **Step 3: URL param** `layout=board|table`
- [ ] **Step 4: E2E** — drag to In Progress succeeds; invalid drag reverts
- [ ] **Step 5: Commit** `feat: support desk board view`

---

### Task 5: Take ticket (executive self-assign)

> **Superseded (2026-08-29):** Take is no longer executive-only. `takeTicketAction` uses `requireUser()`, and `rolesAssignableBySource("SELF")` accepts `ADMIN` and `CS_EXECUTIVE`. Step 3 below is historical — do not re-add `requireRole(["CS_EXECUTIVE"])`. See [2026-08-26-zendesk-desk-dashboard-design.md](../specs/2026-08-26-zendesk-desk-dashboard-design.md).

**Files:**
- Modify: `lib/tickets/server/ticket-service.ts`, `app/(protected)/tickets/actions.ts`, `support-desk.tsx`

- [ ] **Step 1: Write failing test** — executive takes unassigned ticket; second take throws `ALREADY_ASSIGNED`
- [ ] **Step 2: Implement** `takeTicket(prisma, { ticketId, actor })` using `createTicketAssignment` with source `ADMIN` or new source `SELF`
- [ ] **Step 3: `takeTicketAction`** — `requireRole(["CS_EXECUTIVE"])`
- [ ] **Step 4: Take button** on desk for unassigned work rows
- [ ] **Step 5: Commit** `feat: executive take ticket self-assign`

---

### Task 6: Reply templates v2

**Files:**
- Create: `lib/tickets/domain/template-merge.ts`, admin CRUD actions
- Modify: `ReplyTemplate` usage in `ticket-forms.tsx`

Merge fields: `{ticketNumber}`, `{customerFirstName}`, `{projectReference}`, `{clientDue}`

- [ ] **Step 1: Unit test** `renderTemplate(body, context)`
- [ ] **Step 2: Apply on Insert** in ReplyForm
- [ ] **Step 3: Admin CRUD page** — list/create/edit/delete, mailbox scope
- [ ] **Step 4: Authorization** — admin only for CRUD
- [ ] **Step 5: Commit** `feat: reply template merge fields and admin CRUD`

---

### Task 7: Activity timeline

**Files:**
- Create: `lib/tickets/server/ticket-activity.ts`
- Modify: `workspace-pages.tsx`

Aggregate: `TicketStatusEvent`, assignment events (from audit or new records), triage updates, `AI_TRIAGE_APPLIED`, first response timestamp.

- [ ] **Step 1: `listTicketActivity(prisma, ticketId)`** — chronological unified list
- [ ] **Step 2: Collapsible Activity panel** on detail (default collapsed)
- [ ] **Step 3: Integration test**
- [ ] **Step 4: Commit** `feat: unified ticket activity timeline`

---

### Task 8: Restore Ticket Management route

**Files:**
- Create: `app/components/ticket-management.tsx`
- Modify: `app/(protected)/workspace/[section]/page.tsx` — remove redirect for `tickets`

Power list: all desk columns + CSV export button + pagination.

- [ ] **Step 1: Component** with export (`xlsx` already in package.json)
- [ ] **Step 2: Route** `/workspace/tickets` serves component (admin + executive with access filter)
- [ ] **Step 3: Nav link** in app-shell workspace section
- [ ] **Step 4: E2E** — `/workspace/tickets` loads distinct from support-desk
- [ ] **Step 5: Run** `pnpm release:check`
- [ ] **Step 6: Commit** `feat: restore ticket management ops list`

---

## Phase 3 exit criteria

- Board + table layouts work
- Take ticket with conflict handling
- Template merge + admin CRUD
- Activity timeline on detail
- Ticket Management route live
- `pnpm release:check` PASS
