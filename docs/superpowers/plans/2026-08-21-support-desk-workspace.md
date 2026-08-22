# Support Desk Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Support Desk the only email workspace: every Gmail thread on Client mail or Portal mail is one ticket, with triage, assets, refs, client due, internal notes, templates, advisory AI, and Admin assignment — against `docs/superpowers/specs/2026-08-21-support-desk-workspace-design.md`.

**Architecture:** Keep Prisma `Ticket` identity `(mailboxId, gmailThreadId)`. Add additive triage fields and `TicketFileLink`. Classify and extract in `lib/tickets/domain`. Persist in `ingestInboundEmail` / `syncMailbox`. One Support Desk UI with mailbox facets and Work vs Noise. Ticket detail is the work surface. Fake Gmail until Task 11. Ollama stays advisory.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, Auth.js, Vitest, Playwright, existing in-process queues and Ollama `AiInsight`.

## Global Constraints

- Roles remain `ADMIN` and `CS_EXECUTIVE` only. Authorization on the server; hiding UI is not authorization.
- Ticket unique `(mailboxId, gmailThreadId)` and message unique `(ticketId, gmailMessageId)` stay. Do not auto-merge threads.
- Do not change `TicketStatus` meanings or `DEFAULT_SLA_POLICIES` minutes (MEDIUM first response stays 4 hours).
- Admin-only `assignTicket`. No round-robin. Executives only access assigned tickets (`assertTicketAccess`).
- Replies send only as `ticket.mailbox.address`. Never cross-send Client mail vs Portal mail.
- Share/delivery mail is work. Auto-close only OOO, bounces, and narrow empty receipts. monday.com item/assignment and Frame.io comments stay actionable.
- Never log mail bodies, OAuth tokens, signed URLs, or suggested replies.
- Loading, empty, error, disabled/pending on every new screen and action.
- `pnpm release:check` must pass after the last task. Per-task: the named test command.
- Do not rename npm/DB leftover identifiers (`pixofix_cs_ops`, `support@pixofix.test`) as UI work.
- Read `node_modules/next/dist/docs/` before new App Router APIs.

## Progress

Task bodies below still use the original TDD checkboxes. Do **not** re-implement shipped tasks. Do not mix in unrelated leave UI edits.

- [x] Task 1: Classify and mailbox purpose (unit) — shipped on `feat/support-desk-workspace`
- [x] Task 2: Extract assets, project ref, and client due (unit) — shipped
- [x] Task 3: Mailbox-from direction (unit) — shipped
- [x] Task 4: Schema — shipped (`TicketPresence` plus presence banners shipped later)
- [x] Task 5: Ingest classify, links, noise auto-close, outbound-from-mailbox — shipped
- [x] Task 6: Paged `listTicketsForUser` — shipped
- [x] Task 7: Nav collapse and legacy workspace redirects — shipped
- [x] Task 8: Support Desk UI (facets, Work/Noise, counts, assign rail) — shipped
- [x] Task 9: Ticket detail notes, templates, assets, triage — shipped
- [x] Task 10: Advisory AI thread concat — shipped. Presence banners, Insert/Regenerate UI, and ticket-detail short-poll shipped later.
- [x] Task 11: Optional `clientId` match + `getGmailAdapter(mailbox)` signature — shipped. Dual Gmail OAuth/`users.watch` shipped separately ([2026-08-22-dual-gmail-oauth-design.md](../specs/2026-08-22-dual-gmail-oauth-design.md)); fake adapter remains when env tokens are missing.
- [ ] Task 12: Docs / e2e sweep / `pnpm release:check` — operator docs and spec status now record Support Desk; remaining is the release-check commit, not more product work.

## Files

- Create: `lib/tickets/domain/category.ts`, `classify.ts`, `extract-assets.ts`, `extract-reference.ts`, `extract-due.ts`, `mailbox-purpose.ts`, `mailbox-direction.ts`
- Create: `tests/unit/ticket-classify.test.ts`, `tests/unit/ticket-extract.test.ts`, `tests/unit/mailbox-direction.test.ts`
- Create: `prisma/migrations/20260821090000_support_desk_triage/migration.sql`
- Create: `lib/tickets/server/reply-templates.ts` (seed reader)
- Create: `app/components/support-desk.tsx` (desk view extracted from workspace-pages as it grows)
- Modify: `prisma/schema.prisma`
- Modify: `lib/tickets/server/ticket-service.ts`, `presenters.ts`
- Modify: `lib/gmail/sync.ts`, `lib/gmail/types.ts`, `lib/gmail/adapter-factory.ts`, `lib/gmail/fake.ts`
- Modify: `lib/jobs/processors.ts`, `worker.ts`
- Modify: `lib/ai/analyze-ticket.ts`, `lib/ai/schema.ts` (keep `textBody`; concatenate thread into it)
- Modify: `app/(protected)/tickets/actions.ts`, `app/(protected)/workspace/[section]/page.tsx`, `app/(protected)/workspace/tickets/[ticketId]/page.tsx`
- Modify: `app/components/workspace-pages.tsx`, `ticket-table.tsx`, `ticket-forms.tsx`, `app-shell.tsx`
- Modify: `lib/auth/authorization.ts`
- Modify: `tests/integration/tickets.test.ts`, `tests/integration/gmail-sync.test.ts`, `tests/unit/authorization.test.ts`, `tests/e2e/workspace.spec.ts`
- Modify: `AGENTS.md`, `CONTEXT.md`, spec implementation status

---

### Task 1: Classify and mailbox purpose (unit)

**Files:**
- Create: `lib/tickets/domain/category.ts`, `mailbox-purpose.ts`, `classify.ts`
- Test: `tests/unit/ticket-classify.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `TicketCategory` = `"NEW_ORDER" | "REVISION" | "APPROVAL" | "FEEDBACK" | "COMMUNICATION" | "SYSTEM_NOTIFICATION" | "OOO_BOUNCE"`
  - `IntakeChannel` = `"EMAIL" | "PORTAL" | "EXTERNAL_LINK"`
  - `MailboxPurpose` = `"CLIENT" | "PORTAL"`
  - `mailboxPurpose(address: string): MailboxPurpose` — lowercase compare. Portal if address is `orderdatadesh@gmail.com` or `orderdata@pixofix.test`. Else `CLIENT`.
  - `isActionableCategory(category: TicketCategory): boolean` — false only for `OOO_BOUNCE`; `SYSTEM_NOTIFICATION` is not enough (monday.com is actionable).
  - `classifyInboundEmail(input: ClassifyInboundInput): ClassifyInboundResult`

```ts
export type ClassifyInboundInput = {
  mailboxAddress: string;
  fromAddress: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  autoSubmitted?: string;
};

export type ClassifyInboundResult = {
  category: TicketCategory;
  intakeChannel: IntakeChannel;
  actionable: boolean;
};
```

First-match rules (spec order). `actionable` is false only for rules 1–2. For rule 2, require **no** file-host URL (use the same host list as Task 2) and **no** Frame.io comment / monday.com item payload.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { classifyInboundEmail } from "../../lib/tickets/domain/classify";
import { mailboxPurpose } from "../../lib/tickets/domain/mailbox-purpose";

describe("mailboxPurpose", () => {
  it("maps portal addresses and defaults the rest to CLIENT", () => {
    expect(mailboxPurpose("orderdatadesh@gmail.com")).toBe("PORTAL");
    expect(mailboxPurpose("OrderData@pixofix.test")).toBe("PORTAL");
    expect(mailboxPurpose("support@pixofix.com")).toBe("CLIENT");
    expect(mailboxPurpose("support@pixofix.test")).toBe("CLIENT");
  });
});

describe("classifyInboundEmail", () => {
  const client = { mailboxAddress: "support@pixofix.test", fromAddress: "ada@client.com" };

  it("marks OOO and bounces as non-actionable OOO_BOUNCE", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "mailer-daemon@google.com",
        subject: "Delivery Status Notification",
        textBody: "bounce",
      }),
    ).toEqual({
      category: "OOO_BOUNCE",
      intakeChannel: "EMAIL",
      actionable: false,
    });
    expect(
      classifyInboundEmail({
        ...client,
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }).actionable,
    ).toBe(false);
  });

  it("marks empty viewed-file receipts as non-actionable SYSTEM_NOTIFICATION", () => {
    const result = classifyInboundEmail({
      ...client,
      fromAddress: "noreply@dropbox.com",
      subject: "Ada viewed your file",
      textBody: "viewed your file",
    });
    expect(result).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
  });

  it("classifies portal mailbox as NEW_ORDER PORTAL", () => {
    expect(
      classifyInboundEmail({
        mailboxAddress: "orderdata@pixofix.test",
        fromAddress: "portal@pixofix.com",
        subject: "New order 25033",
        textBody: "Order: 25033",
      }),
    ).toEqual({
      category: "NEW_ORDER",
      intakeChannel: "PORTAL",
      actionable: true,
    });
  });

  it("keeps Dropbox share links as NEW_ORDER EXTERNAL_LINK work", () => {
    expect(
      classifyInboundEmail({
        ...client,
        subject: "Files for YETI",
        textBody: "Please use https://www.dropbox.com/s/abc/files",
      }),
    ).toEqual({
      category: "NEW_ORDER",
      intakeChannel: "EXTERNAL_LINK",
      actionable: true,
    });
  });

  it("keeps Frame.io comments and monday.com assignments as work", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "no-reply@frame.io",
        subject: "New comment",
        textBody: "left a comment on https://app.frame.io/reviews/abc",
      }).actionable,
    ).toBe(true);
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
      }),
    ).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: true,
    });
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/unit/ticket-classify.test.ts`

Expected: FAIL (modules not found)

- [x] **Step 3: Write minimal implementation**

Implement `category.ts` (const arrays + types), `mailbox-purpose.ts`, `classify.ts` with the nine-rule ladder from the spec. Export `FILE_LINK_HOSTS` from `extract-assets.ts` only after Task 2 exists — for Task 1, duplicate the host list in `classify.ts` **or** put hosts in `extract-assets.ts` first and import (if you create extract-assets in this task as a host list only, still complete Task 2 extract tests next). Preferred: put `FILE_LINK_HOSTS` in `lib/tickets/domain/extract-assets.ts` and import it from classify even if extract functions land in Task 2.

- [x] **Step 4: Run tests and make sure they pass**

Run: `pnpm test -- tests/unit/ticket-classify.test.ts`

Expected: PASS

- [x] **Step 5: Commit**

```bash
git add lib/tickets/domain tests/unit/ticket-classify.test.ts
git commit -m "test: add Support Desk inbound classify rules"
```

If extract-assets.ts only exports hosts in this task, the commit message may be `feat: add Support Desk inbound classify rules`.

---

### Task 2: Extract assets, project ref, and client due (unit)

**Files:**
- Create: `lib/tickets/domain/extract-assets.ts`, `extract-reference.ts`, `extract-due.ts`
- Test: `tests/unit/ticket-extract.test.ts`

**Interfaces:**
- Produces:
  - `FileLinkProvider` = `"DROPBOX" | "DRIVE" | "WETRANSFER" | "CANTO" | "FILECAMP" | "FRAME_IO" | "OTHER"`
  - `extractFileLinks(textBody: string, htmlBody?: string): Array<{ url: string; host: string; provider: FileLinkProvider }>`
  - Hosts: `dropbox.com`, `dropboxusercontent.com`, `drive.google.com`, `docs.google.com`, `wetransfer.com`, `we.tl`, `canto.com`, `filecamp.com`, `frame.io`
  - Strip URL query from stored `url` when the query contains token-like keys (`dl`, `token`, `sig`, `raw`) — keep path; never log the original query.
  - Deduplicate by normalized URL.
  - `extractProjectReference(subject: string, textBody: string): string | null` — first match of `Pixofix Ref:`, `Ref:`, `Order:` then capture the token (digits or `[A-Za-z0-9-]+`). Normalize to the token only (`30554`, `25033`).
  - `extractClientDue(text: string, sentAt: Date): { clientDueAt: Date | null; clientDueLabel: string | null }`
    - Honor explicit TZ: `PST`, `PDT`, `EST`, `EDT`, `UTC`, `GMT`.
    - Example `Due Date: 8/21 by 12 PM PST` → `clientDueAt` in UTC; year from `sentAt` if omitted.
    - If a due phrase exists but TZ is missing: `clientDueAt` null, `clientDueLabel` the raw phrase. Do **not** assume `Asia/Dhaka`.

- [x] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { extractFileLinks } from "../../lib/tickets/domain/extract-assets";
import { extractProjectReference } from "../../lib/tickets/domain/extract-reference";
import { extractClientDue } from "../../lib/tickets/domain/extract-due";

it("extracts Dropbox and Frame.io links with providers", () => {
  const links = extractFileLinks(
    "files https://www.dropbox.com/s/abc/pack.zip and https://app.frame.io/reviews/xyz",
  );
  expect(links.map((l) => l.provider).sort()).toEqual(["DROPBOX", "FRAME_IO"]);
});

it("reads Pixofix Ref and Order tokens", () => {
  expect(extractProjectReference("YETI", "Pixofix Ref: 30554")).toBe("30554");
  expect(extractProjectReference("Order: 25033 ready", "")).toBe("25033");
});

it("parses an explicit PST due date and keeps unlabeled local times as labels only", () => {
  const sentAt = new Date("2026-08-01T00:00:00.000Z");
  const parsed = extractClientDue("Due Date: 8/21 by 12 PM PST", sentAt);
  expect(parsed.clientDueAt).toBeInstanceOf(Date);
  expect(parsed.clientDueAt?.toISOString()).toContain("2026-08-21");
  const labeled = extractClientDue("please deliver by tomorrow at 9 AM", sentAt);
  expect(labeled.clientDueAt).toBeNull();
  expect(labeled.clientDueLabel).toMatch(/9 AM/i);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/unit/ticket-extract.test.ts`

Expected: FAIL

- [x] **Step 3: Implement extract helpers**

- [x] **Step 4: Run tests**

Run: `pnpm test -- tests/unit/ticket-classify.test.ts tests/unit/ticket-extract.test.ts`

Expected: PASS

- [x] **Step 5: Commit**

```bash
git add lib/tickets/domain tests/unit/ticket-extract.test.ts
git commit -m "feat: extract ticket file links, project refs, and client due"
```

---

### Task 3: Mailbox-from direction (unit)

**Files:**
- Create: `lib/tickets/domain/mailbox-direction.ts`
- Test: `tests/unit/mailbox-direction.test.ts`

**Interfaces:**
- Produces: `isMailboxOutbound(fromAddress: string, mailboxAddress: string): boolean` — trim, lowercase, exact email match.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";

import { isMailboxOutbound } from "../../lib/tickets/domain/mailbox-direction";

describe("isMailboxOutbound", () => {
  it("treats the mailbox address as outbound regardless of case and surrounding space", () => {
    expect(
      isMailboxOutbound("Support@pixofix.test", "support@pixofix.test"),
    ).toBe(true);
    expect(
      isMailboxOutbound("  support@pixofix.test  ", "support@pixofix.test"),
    ).toBe(true);
  });

  it("does not treat a customer sender as mailbox-authored", () => {
    expect(
      isMailboxOutbound("ada@client.com", "support@pixofix.test"),
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Run** `pnpm test -- tests/unit/mailbox-direction.test.ts` — expect FAIL (module not found)

- [ ] **Step 3: Implement** `lib/tickets/domain/mailbox-direction.ts`:

```ts
export function isMailboxOutbound(
  fromAddress: string,
  mailboxAddress: string,
): boolean {
  return fromAddress.trim().toLowerCase() === mailboxAddress.trim().toLowerCase();
}
```

- [ ] **Step 4: Run** `pnpm test -- tests/unit/mailbox-direction.test.ts` — expect PASS, then commit `feat: detect mailbox-authored Gmail as outbound`

---

### Task 4: Schema — triage fields, file links, internal notes, templates, presence

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260821090000_support_desk_triage/migration.sql`

**Produces (Prisma):**

Enums: `TicketCategory`, `IntakeChannel`, `FileLinkProvider`, `TicketPresenceState` (`VIEWING` | `REPLYING`). Add `INTERNAL` to `TicketMessageDirection`.

On `Ticket`: `category` default `COMMUNICATION`, `intakeChannel` default `EMAIL`, `actionable` default `true`, `projectReference String?`, `clientDueAt DateTime?`, `clientDueLabel String?`, `clientId String?` FK to `Client` `onDelete SetNull`. Indexes: `mailboxId`, `category`, `actionable`, `projectReference`, `status`.

`TicketFileLink`: `id`, `ticketId`, `url`, `host`, `provider`, `createdAt`. Index `ticketId`.

`ReplyTemplate`: `id`, `title`, `body`, `mailboxId String?`, `sortOrder Int`, timestamps. FK mailbox optional.

`TicketPresence`: `id`, `ticketId`, `userId`, `state`, `updatedAt`. Unique `(ticketId, userId)`.

Migration SQL must also **seed** four `ReplyTemplate` rows (null `mailboxId`), exact copy:

1. title `Files received`, body `Well noted. We have received the files.`
2. title `Revision in progress`, body `Thank you. We are working on the revision and will update you shortly.`
3. title `Awaiting approval`, body `The files are ready for your review. Please let us know if you approve or have further feedback.`
4. title `Files needed`, body `Please share the files (or the Dropbox / Drive / WeTransfer link) so we can proceed.`

- [ ] **Step 1: Write the migration and schema** (no app behavior yet)

- [ ] **Step 2: Run** `pnpm prisma:validate` and `pnpm prisma:generate`

Expected: PASS

- [ ] **Step 3: Commit** `feat: add Support Desk triage schema`

---

### Task 5: Ingest persists classify, links, noise auto-close, outbound-from-mailbox

**Files:**
- Modify: `lib/tickets/server/ticket-service.ts`, `lib/gmail/sync.ts`
- Test: `tests/integration/tickets.test.ts`, `tests/integration/gmail-sync.test.ts`

**Interfaces:**
- Consumes: Task 1–3 helpers
- Produces: `ingestInboundEmail` still returns `{ ticket, created, messageCreated }`
  - On create: set category, channel, actionable, projectReference, clientDue*, create `TicketFileLink` rows
  - On `actionable === false`: after create, `transitionTicket` to `CLOSED` with reason `Auto-closed: not actionable` (NEW → CLOSED is allowed)
  - Customer reply on existing ticket: re-run classify on the new message. If `actionable`, keep `statusAfterCustomerReply`. If not actionable, **do not reopen** (leave RESOLVED/CLOSED)
  - New helper `ingestMailboxAuthoredMessage` (or branch in `syncMailbox`): if `isMailboxOutbound(from, mailbox.address)`:
    - If ticket exists for `(mailboxId, threadId)`: create `OUTBOUND` message if new `gmailMessageId`; do not change `customerEmail`
    - If no ticket: skip create (`processed` still counts the history row). Return without a customer ticket
- `syncMailbox` must load mailbox address, call outbound branch **before** treating every row as inbound
- Do not enqueue AI for `actionable === false` (Task 10 will also skip in the processor; ingest should not add those ids to `ticketIds` **or** processor skips — do both: omit noise ticket ids from `syncMailbox` return `ticketIds`)

- [ ] **Step 1: Write failing integration tests** (add to existing describe; reuse `createMailbox` / `inbound` helpers; add `htmlBody`/`textBody` on inbound when needed)

Cases:

1. Client mailbox + Dropbox URL → ticket `NEW_ORDER` / `EXTERNAL_LINK` / `actionable true` + one `TicketFileLink` provider `DROPBOX`
2. `autoSubmitted` OOO → status `CLOSED`, `actionable false`, open-count query would exclude it
3. Portal mailbox `orderdata@pixofix.test` → `NEW_ORDER` / `PORTAL`
4. Resolved ticket + inbound “viewed your file” noreply with no share URL → stays `RESOLVED`
5. Resolved ticket + inbound “please revise shot 3” → `OPEN`
6. `syncMailbox` with FakeGmail message `from.email === mailbox.address` on an existing thread → `OUTBOUND` message, `customerEmail` still the client
7. `syncMailbox` mailbox-from message with no existing thread → `ticket.count` stays 0

- [ ] **Step 2: Run** `pnpm test:integration -- tests/integration/tickets.test.ts tests/integration/gmail-sync.test.ts`

Expected: FAIL

- [ ] **Step 3: Implement ingest + sync**

- [ ] **Step 4: PASS then commit** `feat: classify inbound mail and record mailbox-authored replies`

---

### Task 6: Paged listTicketsForUser + presenters

**Files:**
- Modify: `lib/tickets/server/ticket-service.ts`, `lib/tickets/server/presenters.ts`, `app/components/ticket-table.tsx`
- Test: `tests/integration/tickets.test.ts`

**Interfaces:**

```ts
export type TicketListView = "all" | "unassigned" | "mine";

export type TicketListFilter = {
  status?: TicketStatus;
  search?: string;
  mailboxId?: string;
  actionable?: boolean; // default true for desk Work
  view?: TicketListView;
  category?: TicketCategory;
  take?: number; // default 50, max 50
  cursor?: string; // ticket id
};

export type TicketListPage = {
  rows: Ticket[]; // include mailbox, assignment.assignee
  nextCursor: string | null;
};
```

Change `listTicketsForUser` to return `TicketListPage` (breaking for current callers — update Support Desk page in Task 8; update this task’s integration tests and any other callers in the same commit).

Rules:

- Executive: always `assignment.assigneeId = actor.id`. Ignore `view: "unassigned"` and `view: "all"` (treat as mine). Do not throw.
- Admin `unassigned`: `assignment` is null
- Admin `mine`: assigned to admin id (usually empty)
- Admin `all` or omitted: no assignment filter
- Default `actionable: true`. Pass `actionable: false` for Noise. Pass `undefined` only if a future “all including noise” is needed — desk uses true or false explicitly.
- Order: `createdAt desc`, then `id desc`. `take` 50. If `take+1` rows, `nextCursor` is last included id.

`toTicketRow` adds: `mailboxAddress`, `mailboxLabel` (`Client mail` if `mailboxPurpose` CLIENT else `Portal mail`), `category`, `projectReference`, `clientDueAt`, `clientDueLabel`, `actionable`.

- [ ] **Step 1: Failing tests** — executive cannot list another mailbox’s unassigned tickets; admin unassigned excludes assigned; page size 50 with nextCursor; Work default excludes `actionable false`

- [ ] **Step 2: Run integration — FAIL**

- [ ] **Step 3: Implement + fix compile of workspace page temporarily** (page can `.rows` until Task 8)

- [ ] **Step 4: PASS then commit** `feat: page and filter Support Desk ticket lists`

---

### Task 7: Nav collapse and legacy workspace redirects

**Files:**
- Modify: `lib/auth/authorization.ts`, `app/(protected)/workspace/[section]/page.tsx`, `app/components/app-shell.tsx`
- Test: `tests/unit/authorization.test.ts`, `tests/e2e/workspace.spec.ts` (nav assertions; full desk e2e in Task 8)

**Behavior:**

- Nav items: Support Desk + Upload/Download only (plus existing Clients on executive workspace group). Remove Assignment, Assigned Task, Ticket Management.
- `requiredRolesForPath("/workspace/assignment")` stays `["ADMIN"]`. `assigned-task` stays `["CS_EXECUTIVE"]`.
- When Admin loads `/workspace/assignment`, `redirect("/workspace/support-desk?view=unassigned")` from the section page (do not next.config-redirect; executives must still hit forbidden).
- When Executive loads `/workspace/assigned-task`, `redirect("/workspace/support-desk?view=mine")`.
- When either role loads `/workspace/tickets` (no extra path), `redirect("/workspace/support-desk?view=all")`. Executive `view=all` still only their tickets (Task 6).
- Ticket detail `/workspace/tickets/[ticketId]` unchanged.

- [ ] **Step 1: Unit tests** — nav arrays no longer include those three hrefs; path roles unchanged

- [ ] **Step 2: FAIL then implement**

- [ ] **Step 3: Adjust e2e that `goto("/workspace/assignment")` expects heading Assignment** — Admin should land on Support Desk Unassigned. Implement inline assign in this task using existing `AssignTicketForm` on unassigned rows if Task 8 has not landed yet. **Do not leave a dead Assignment page.**

- [ ] **Step 4: Commit** `feat: make Support Desk the email workspace entry`

---

### Task 8: Support Desk UI (facets, Work/Noise, counts, assign rail)

**Files:**
- Create: `app/components/support-desk.tsx`
- Modify: `app/(protected)/workspace/[section]/page.tsx`, `app/components/ticket-table.tsx`, `app/components/workspace-pages.tsx`
- Test: `tests/e2e/workspace.spec.ts`

**Query params:** `mailbox=all|client|portal` (default all), `view=all|unassigned|mine`, `work=1|0` (`1` default Work / actionable true; `0` Noise), existing `q`, `status`, `cursor`.

**Server:** resolve `mailboxId` from purpose (findUnique address or findFirst purpose via `mailboxPurpose` on all mailboxes). Counts scoped to facet + role + actionable (unless Noise): Open = NEW+OPEN, In Progress, Resolved, SLA breached (existing evaluateSla), Client due soon = `clientDueAt` within 2 hours or past, status in `NEW | OPEN | IN_PROGRESS | PENDING_CUSTOMER`.

**UI copy:**

- Facets: `All mailboxes` | `Client mail` | `Portal mail`
- Views: Admin `All` `Unassigned` `Mine`. Executive: only `Mine` (default). Hide Unassigned/All controls for executive.
- Work | Noise
- Empty Work Client: `No Client mail tickets yet`
- Empty Work Portal: `No Portal mail tickets yet`
- Empty Noise: `No noise in this mailbox`
- Loading: keep table/count card footprint (`loading.tsx` already exists for detail; add `app/(protected)/workspace/[section]/loading.tsx` if missing)
- Error: keep existing action errors; list page is RSC — if list throws, error boundary with retry (existing pattern)

**Columns:** Ticket ID, mailbox short label, from, subject, category, project ref, status, priority, agent, org SLA, client due (show `clientDueLabel` if no `clientDueAt`; color danger when due within 2h or past).

**Assign:** Unassigned view, Admin, `AssignTicketForm` per row. Agent rail: active CS executives, name, employeeId, count of assigned tickets where `actionable` and status not CLOSED.

**Poll:** client wrapper `router.refresh()` every 5s on the desk, `prefers-reduced-motion` still refresh (no animation). Same layout.

- [ ] **Step 1: E2E fail** — Admin Support Desk shows Client/Portal facets; `/workspace/assignment` URL becomes support-desk unassigned; assign Printer jam still works; executive has no Assignment nav and no Unassigned control; executive `/workspace/assignment` still forbidden notice

- [ ] **Step 2: Implement UI**

- [ ] **Step 3: PASS targeted e2e** `pnpm test:e2e tests/e2e/workspace.spec.ts`

- [ ] **Step 4: Commit** `feat: unify Support Desk mailbox facets and work queue`

---

### Task 9: Ticket detail — triage, assets, related, notes, templates

**Files:**
- Modify: `app/(protected)/workspace/tickets/[ticketId]/page.tsx`, `app/components/workspace-pages.tsx`, `ticket-forms.tsx`, `app/(protected)/tickets/actions.ts`, `lib/tickets/server/ticket-service.ts`
- Create: `lib/tickets/server/reply-templates.ts` — `listReplyTemplates(prisma, mailboxId: string)` returns mailbox-scoped plus `mailboxId null`, order by `sortOrder`

**Interfaces:**

```ts
addInternalNote(prisma, { ticketId, actor, body: string }): Promise<Ticket>
updateTicketTriage(prisma, {
  ticketId, actor,
  category?: TicketCategory,
  intakeChannel?: IntakeChannel,
  projectReference?: string | null,
  clientDueAt?: Date | null,
  clientDueLabel?: string | null,
  actionable?: boolean,
}): Promise<Ticket>
listRelatedTickets(prisma, { ticketId, actor }): Promise<Array<{ id, number, subject }>>
```

`addInternalNote`: `assertTicketAccess`; trim body required; create `TicketMessage` with `direction: "INTERNAL"`, `gmailMessageId` = `internal:${cuid()}`, `fromAddress: "internal"`, `toAddresses: []`, `subject: ticket.subject`, `sentAt: now`, `createdById`. Never call Gmail.

`updateTicketTriage`: Admin or assignee only (same access as ticket). Write `AuditLog` action `TICKET_TRIAGE_UPDATED`. If flipping `actionable` from false to true on CLOSED with reason auto-close, do not auto-reopen; Admin can change status separately.

Related: same `projectReference` non-null, include both mailboxes, exclude self, cap 10, `assertTicketAccess` per row for executives (only theirs).

UI:

- Show mailbox address + “Replies send as {address}”
- Assets panel heading `Assets`; empty `No file links on this ticket`; links `target=_blank` rel noreferrer
- Related heading `Related tickets`
- Thread: INTERNAL visually muted vs INBOUND/OUTBOUND
- `Add note` separate from `Send reply`. Reply placeholder unchanged: `Write a reply. This is sent only after you click Send.`
- Template chips: button per title; click appends body to the reply textarea (client). Insert does not send. Hide chip row if zero templates.
- Triage editors: selects + text fields + pending save
- Org SLA and client due separate; client due uses danger when within 2h or past

- [ ] **Step 1: Integration tests** — internal note does not create OUTBOUND / does not call adapter (unit the service); executive cannot note on unassigned; templates seed returns 4; related by ref; triage update forbidden for other executive

- [ ] **Step 2: FAIL then implement**

- [ ] **Step 3: E2E** — executive opens assigned ticket, clicks Files received chip, textarea contains `Well noted. We have received the files.`, Send still required; Add note appears in thread without “Send reply” side effect

- [ ] **Step 4: Commit** `feat: add ticket assets, notes, templates, and triage`

---

### Task 10: Presence banner and advisory AI thread summary

**Files:**
- Modify: `lib/tickets/server/ticket-service.ts`, `app/(protected)/tickets/actions.ts`, ticket detail client island, `lib/ai/analyze-ticket.ts`, `lib/jobs/processors.ts`
- Test: `tests/integration/ai-insights.test.ts` (extend), new `tests/integration/ticket-presence.test.ts` or tickets.test.ts

**Presence:**

```ts
heartbeatTicketPresence(prisma, { ticketId, actor, state: "VIEWING" | "REPLYING" }): Promise<void>
listTicketPresence(prisma, { ticketId, actor, now?: Date }): Promise<Array<{ userId, name, state }>>
```

Ignore rows with `updatedAt` older than 20s. Exclude the viewer. Copy: `{name} is viewing this ticket` / `{name} is drafting a reply`. Client: heartbeat every 8s while detail mounted; `REPLYING` while reply textarea focused. Poll presence every 5s. Not a lock. Do not write AuditLog.

**AI:**

- `analyzeTicket`: if ticket `actionable === false`, create `FAILED` or skip (prefer skip / no row). Else load last 20 messages, concatenate `fromAddress + textBody` oldest-first, cap 12_000 characters. Pass as existing `provider.analyze({ subject, textBody: thread })`. Never log prompt.
- `processAiInsightJob`: skip if `actionable === false`. Allow `{ force: true }` to insert a new insight even if one exists (regenerate). UI: Insert suggested reply into draft; label generated; Regenerate button requeues force. Ollama down already FAILED. Do not auto-send.

- [ ] **Step 1: Tests** — analyze uses second message text not only first; skip noise tickets; presence expires after 20s; heartbeat upserts unique (ticketId, userId)

- [ ] **Step 2: Implement**

- [ ] **Step 3: Commit** `feat: add ticket presence and thread-aware advisory AI`

---

### Task 11: Optional client match + dual Gmail adapter signature

**11a Client match**

On inbound create, if `customerEmail` matches `ClientContact.email` (case-insensitive), set `ticket.clientId`. Display internal name on detail. Tickets remain valid if unmatched.

Test: ingest with matching contact sets `clientId`; unknown email leaves null.

**11b Adapter per mailbox (fake-complete; real OAuth later if env missing)**

- Change `getGmailAdapter(mailboxId: string): GmailAdapter`
- Fake still returned when no Google credentials
- `listHistory` / `getMessage` / `sendReply` / `renewWatch` stay on the interface; factory binds mailbox id for logging only on fake
- Call sites: `tickets/actions.ts`, `processors.ts` pass `ticket.mailboxId` / job `mailboxId`
- Worker: call `renewWatch` per mailbox when a real adapter exists; skip on fake
- `WORKER_POLL_MS` default **1000** (catch-up). Process-on-push already in webhook. Do not claim 5s SLO in tests.
- Do not implement production OAuth in this task unless credentials and runbooks are already being connected in the same change. If env is absent, keep FakeGmailAdapter. Document remaining real connect in AGENTS.md known gaps: dual OAuth still later if not wired.

- [ ] **Step 1: Tests** — `getGmailAdapter` requires mailboxId (TypeScript + call sites compile); client match integration; existing gmail-sync still passes

- [ ] **Step 2: Implement 11a always; 11b signature + fake**

- [ ] **Step 3: Commit** `feat: match tickets to clients and bind Gmail adapter to mailbox`

---

### Task 12: Docs, e2e sweep, release check

**Files:** `AGENTS.md`, `CONTEXT.md`, `docs/superpowers/specs/2026-08-21-support-desk-workspace-design.md` (implementation status → shipped slices), `docs/runbooks/office-server.md` (one line: 99.9% is ops SLO, not an in-app dashboard), `tests/e2e/workspace.spec.ts`

**CONTEXT.md language to add:**

- **Client mail**: mailbox `support@pixofix.com` (tests `support@pixofix.test`).
- **Portal mail**: mailbox `orderdatadesh@gmail.com` (tests `orderdata@pixofix.test`).
- **Work / Noise**: actionable tickets vs auto-closed OOO/receipts.
- **Project reference**: token from `Pixofix Ref:` / `Order:`; related tickets share it; not a merge.
- **Internal note**: ticket message not sent via Gmail.

**AGENTS.md:** Support Desk is the email workspace; redirects; two mailboxes; classify; Files page still local-only; real dual Gmail OAuth if still fake.

E2E must cover: facets, Work vs Noise (seed a closed noise ticket if e2e seed allows — otherwise integration-only for noise), redirects, executive forbidden Unassigned via assignment URL, template insert does not send, Files page unchanged.

- [ ] **Step 1: Update docs**

- [ ] **Step 2: Run** `pnpm release:check`

Expected: all gates PASS

- [ ] **Step 3: Commit** `docs: record Support Desk as the email workspace`

---

## Spec coverage

- Dual mailboxes, thread = ticket → Tasks 5, 6, 8
- Classify / noise / share-is-work → Tasks 1, 5
- Assets / ref / client due → Tasks 2, 5, 9
- Direction-aware outbound → Tasks 3, 5
- Desk IA / redirects / assign → Tasks 7, 8
- Notes / templates / related / triage → Task 9
- Presence → Task 10
- Advisory AI full thread → Task 10
- ClientId → Task 11a
- Gmail adapter mailbox + poll → Task 11b
- NFRs idempotency → already + Task 5 tests
- Sub-5s / real OAuth → Task 11b fake-complete; production OAuth remains known gap if env unset
- Out of scope (OpenAI, Socket.io, IMAP, round-robin, auto-merge) → not tasked
