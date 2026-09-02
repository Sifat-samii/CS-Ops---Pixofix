# Ticket Detail Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Closed is final (follow-up tickets on the same Gmail thread) and `/workspace/tickets/[ticketId]` becomes a Zendesk-style three-pane agent workspace.

**Architecture:** Domain first. Drop the full unique on `(mailboxId, gmailThreadId)`, add a partial unique for non-Closed rows and `followUpOfId`, rewrite both ingest lookups, then rebuild detail UI on those services. Human-only email is unchanged: follow-up create and auto-close never send Gmail.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, Vitest (unit + PGlite integration), Playwright e2e, existing Gmail adapter and ticket actions.

## Global Constraints

- Keep all seven `TicketStatus` values. UI **Solved** = `RESOLVED`. Closed has no outgoing transitions.
- At most one non-Closed ticket per `(mailboxId, gmailThreadId)`. Follow-ups reuse `gmailThreadId`.
- `assertTicketAccess` unchanged. UI Create follow-up Takes the actor. Ingest follow-ups stay unassigned.
- `assertHumanInitiatedClientReply` still gates `sendTicketReply`. Auto-close and follow-up create never call `sendReply`.
- No cmdk, no DOMPurify. Assignee picker is a filterable listbox. Inbound thread shows `textBody`.
- Extract only `TicketDetailView` from `workspace-pages.tsx`.
- Sign-off still blocks on assigned Solved. Busy/On Break assign-other unchanged.
- After each phase: `pnpm lint`, `pnpm typecheck`, targeted tests; `pnpm release:check` before calling the slice done.

**Spec:** [docs/superpowers/specs/2026-08-30-ticket-detail-workspace-design.md](../specs/2026-08-30-ticket-detail-workspace-design.md)

---

## File map

**Phase 1 (domain)**

- Modify: `lib/tickets/domain/status.ts`
- Create: `lib/tickets/domain/follow-up.ts`
- Modify: `lib/tickets/domain/sla.ts` (Closed→Open `resolvedAt` clear unused; Resolved→Open stays)
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260830120000_ticket_follow_up/migration.sql`
- Modify: `lib/tickets/server/ticket-service.ts` (both ingest lookups, follow-up create)
- Create: `lib/tickets/server/auto-close-worker.ts`
- Modify: `worker.ts`
- Tests: `tests/unit/ticket-status.test.ts`, `tests/unit/ticket-follow-up.test.ts`, `tests/unit/ticket-auto-close.test.ts`, `tests/integration/tickets.test.ts`, `tests/integration/gmail-sync.test.ts`, `tests/integration/ticket-follow-up.test.ts`, `tests/integration/ticket-auto-close.test.ts`

**Phase 2 (shell)** — `ticket-detail-workspace.tsx`, metadata / assignee / customer panels, `status-label.ts`, `[ticketId]/error.tsx`, actions for priority/tags/follow-up, wire Take/Release

**Phase 3 (composer)** — `ticket-composer.tsx`, optional `afterStatus`, thread chrome, e2e

**Phase 4** — Messages dialect → HTML, Gmail MIME attachments

---

### Task 1: Closed has no outgoing transitions

**Files:**
- Modify: `lib/tickets/domain/status.ts`
- Test: `tests/unit/ticket-status.test.ts`

**Interfaces:**
- Consumes: existing `canTransition` / `statusAfterCustomerReply`
- Produces: `CLOSED: []`; `statusAfterCustomerReply("CLOSED")` returns `"CLOSED"`

- [ ] **Step 1: Write the failing assertions**

In `tests/unit/ticket-status.test.ts` replace the reopen test and add Closed-is-final cases:

```ts
  it("forbids reopening a closed ticket", () => {
    expect(canTransition("CLOSED", "OPEN")).toBe(false);
    expect(canTransition("CLOSED", "RESOLVED")).toBe(false);
    expect(() => assertTransition("CLOSED", "OPEN")).toThrow(/CLOSED to OPEN/);
  });

  it("reopens solved tickets when the customer replies and leaves closed tickets closed", () => {
    expect(statusAfterCustomerReply("RESOLVED")).toBe("OPEN");
    expect(statusAfterCustomerReply("CLOSED")).toBe("CLOSED");
    expect(statusAfterCustomerReply("IN_PROGRESS")).toBe("IN_PROGRESS");
  });
```

Keep the happy-path test (`RESOLVED` → `CLOSED` still allowed).

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run tests/unit/ticket-status.test.ts`

Expected: FAIL — `canTransition("CLOSED", "OPEN")` is currently true; `statusAfterCustomerReply("CLOSED")` is `"OPEN"`.

- [ ] **Step 3: Minimal implementation**

In `lib/tickets/domain/status.ts`:

```ts
    RESOLVED: ["CLOSED", "OPEN"],
    CLOSED: [],
```

```ts
export function statusAfterCustomerReply(current: TicketStatus): TicketStatus {
  return current === "RESOLVED" ? "OPEN" : current;
}
```

- [ ] **Step 4: Run the unit test**

Run: `pnpm exec vitest run tests/unit/ticket-status.test.ts`

Expected: PASS

- [ ] **Step 5: Commit** (with later Phase 1 files if this session batches the domain slice)

---

### Task 2: Follow-up copy rules (pure)

**Files:**
- Create: `lib/tickets/domain/follow-up.ts`
- Test: `tests/unit/ticket-follow-up.test.ts`

**Interfaces:**
- Produces:

```ts
export const AUTO_CLOSE_RESOLVED_AFTER_MS = 4 * 24 * 60 * 60 * 1000;
export const AUTO_CLOSE_REASON = "Auto-closed after 4 days solved";
export const FOLLOW_UP_CREATED_REASON = "Follow-up created from closed ticket";

export function shouldCreateFollowUp(status: TicketStatus, actionable: boolean): boolean;
export function isDueForAutoClose(resolvedAt: Date | null, now: Date): boolean;
export function followUpTicketData<T extends FollowUpSource>(parent: T): Omit<T, never> & { followUpOfId: string };
```

Copy fields: `mailboxId`, `gmailThreadId`, `subject`, `customerEmail`, `customerName`, `clientId`, `tags`, `category`, `intakeChannel`, `projectReference`, `priority`, `workstream`, `actionable`. Do not copy `id`, `number`, `status`, assignment, SLA clocks, messages.

- [ ] **Step 1: Write failing unit tests** in `tests/unit/ticket-follow-up.test.ts` covering `shouldCreateFollowUp` (Closed+actionable true; Closed+noise false; Solved+actionable false) and copy (gmailThreadId reused, followUpOfId set, number/status not copied).

- [ ] **Step 2: Run — expect FAIL** (module missing)

- [ ] **Step 3: Implement `lib/tickets/domain/follow-up.ts`**

- [ ] **Step 4: Run — expect PASS**

---

### Task 3: Schema — follow-up + partial unique

**Files:**
- Modify: `prisma/schema.prisma` `Ticket` model
- Create: `prisma/migrations/20260830120000_ticket_follow_up/migration.sql`

```prisma
  followUpOfId String?
  followUpOf   Ticket?  @relation("TicketFollowUp", fields: [followUpOfId], references: [id], onDelete: Restrict)
  followUps    Ticket[] @relation("TicketFollowUp")

  @@index([mailboxId, gmailThreadId])
  @@index([followUpOfId])
```

Remove `@@unique([mailboxId, gmailThreadId])`.

Migration:

```sql
DROP INDEX "Ticket_mailboxId_gmailThreadId_key";

ALTER TABLE "Ticket" ADD COLUMN "followUpOfId" TEXT;

CREATE INDEX "Ticket_mailboxId_gmailThreadId_idx"
  ON "Ticket"("mailboxId", "gmailThreadId");

CREATE INDEX "Ticket_followUpOfId_idx" ON "Ticket"("followUpOfId");

CREATE UNIQUE INDEX "Ticket_mailboxId_gmailThreadId_open_key"
  ON "Ticket"("mailboxId", "gmailThreadId")
  WHERE "status" <> 'CLOSED';

ALTER TABLE "Ticket"
  ADD CONSTRAINT "Ticket_followUpOfId_fkey"
  FOREIGN KEY ("followUpOfId") REFERENCES "Ticket"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
```

- [ ] **Step 1: Apply schema + migration**
- [ ] **Step 2: `pnpm prisma:generate` and `pnpm prisma:validate`**
- [ ] **Step 3: Confirm generated client has no `mailboxId_gmailThreadId` unique input** (ingest will fail typecheck until Task 4)

---

### Task 4: Ingest follow-up + current-thread lookup

**Files:**
- Modify: `lib/tickets/server/ticket-service.ts`
- Test: `tests/integration/ticket-follow-up.test.ts` and reopen cases in `tests/integration/tickets.test.ts`

**Interfaces:**
- Produces: `findCurrentTicketForThread(tx, { mailboxId, gmailThreadId })` — non-Closed first, else latest Closed
- Produces: `createFollowUpFromClosed(tx, { parent, actorId?: string, inbound?: { input, triage } })`
- `ingestInboundEmail`: if current is Closed and actionable → follow-up; if Closed and noise → append to Closed; if Solved and actionable → existing reopen append
- `ingestMailboxAuthoredMessage`: attach to non-Closed current; if only Closed, skip (no follow-up)

Lock parent:

```ts
await transaction.$queryRaw`
  SELECT "id" FROM "Ticket" WHERE "id" = ${parent.id} FOR UPDATE
`;
```

Then re-check no non-Closed sibling before insert.

- [ ] **Step 1: Integration test** — Closed + actionable inbound: original stays Closed, new ticket `followUpOfId` set, same `gmailThreadId`, new number, unassigned, message on the follow-up only
- [ ] **Step 2: Run — expect FAIL**
- [ ] **Step 3: Implement lookup + create + both ingest sites**
- [ ] **Step 4: Also assert Solved still reopens (existing test); noise on Closed does not follow-up; duplicate gmailMessageId does not create a second follow-up**
- [ ] **Step 5: Update `tests/integration/gmail-sync.test.ts` copy** from “one ticket per Gmail thread” to “at most one non-Closed ticket per Gmail thread” (same-thread first ingest still one ticket)

---

### Task 5: Auto-close worker

**Files:**
- Create: `lib/tickets/server/auto-close-worker.ts`
- Modify: `worker.ts`
- Test: `tests/unit/ticket-auto-close.test.ts` (`isDueForAutoClose`), `tests/integration/ticket-auto-close.test.ts`

Use `transitionTicket` from `lib/tickets/server/transition.ts` (no actor). Reason `AUTO_CLOSE_REASON`. Never import Gmail.

Throttle in `worker.ts` like SLA (`WORKER_SLA_POLL_MS` is fine to reuse, or `WORKER_AUTO_CLOSE_POLL_MS` defaulting to the same 5 minutes).

- [ ] **Step 1: Failing tests** — Solved with `resolvedAt` 5 days ago closes; Solved 1 hour ago stays; already Closed skipped; Open skipped
- [ ] **Step 2: Implement `closeResolvedTickets(prisma, now)`**
- [ ] **Step 3: Hook `worker.ts`**
- [ ] **Step 4: Run unit + integration — expect PASS**

---

### Task 6: Docs for Phase 1 contracts

Already started in AGENTS.md / CONTEXT.md / 2026-08-21 Support Desk spec / this plan. Finish quote-and-replace for identity and Daily process rule 6. SOP-CS-02: Solved reopen stays on the thread; Closed follow-up is the exception.

- [ ] **Step 1: Patch docs listed in the spec**
- [ ] **Step 2: Phase 1 `pnpm lint`, `pnpm typecheck`, unit + integration ticket tests**

---

### Task 7: Three-pane shell (Phase 2)

**Files:** `app/components/ticket-detail-workspace.tsx` (extract `TicketDetailView` only), `ticket-metadata-panel.tsx`, `ticket-assignee-picker.tsx`, `ticket-customer-panel.tsx`, `lib/tickets/domain/status-label.ts`, `[ticketId]/error.tsx`, `[ticketId]/loading.tsx`, `[ticketId]/page.tsx`, `app/(protected)/tickets/actions.ts`

**Interfaces:**
- `statusLabel(status: TicketStatus): string` — Solved for `RESOLVED`
- `listCustomerTicketHistory(prisma, { actor, clientId, customerEmail, excludeTicketId, take: 10 })`
- `updateTicketPriorityAction` / `mutateTicketTagsAction` / `createFollowUpTicketAction` (Take then `redirect`)

Assignee picker: filter `listPresentExecutives` to Busy/On Break; client-side filter on name + employeeId.

Loading/empty/error: three-pane skeleton; `[ticketId]/error.tsx` mirrors views error.

---

### Task 8: Composer (Phase 3)

Replace `TicketConversationSection` on detail only. Optional `afterStatus` on reply/note. `recordAgentReply` skips auto `IN_PROGRESS` when `afterStatus` is set. Preserve `Reply message` / `Send reply` labels. Update Playwright.

- [x] Public reply / Internal note dropdown
- [x] Submit as on reply and note
- [x] `recordAgentReply` skips auto In progress when `afterStatus` is set
- [x] Playwright updated for the composer control

---

### Task 9: Rich text + outbound attachments (Phase 4)

Messages format toolbar → generated HTML. Inbound stays `textBody`. Scan then MIME-extend `GmailAdapter.sendReply`. Internal-note files never Gmail.

- [x] `messageBodyToHtml` (escape, never parse user HTML)
- [x] Scan attachments before `sendReply`
- [x] MIME mixed + html alternative
- [x] Internal-note files use `ingestAttachment` only

---

## Self-review

1. Spec coverage: Closed-is-final, follow-up identity, auto-close, three-pane, composer, customer rail, tags/Release/priority, human-only, tests — each has a task.
2. No TBD placeholders.
3. Types: `createFollowUpFromClosed`, `findCurrentTicketForThread`, `AUTO_CLOSE_REASON`, `statusLabel` — names match the spec.
