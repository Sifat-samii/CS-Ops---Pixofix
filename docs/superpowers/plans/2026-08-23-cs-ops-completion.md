# TUUO CS Ops Completion — Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete TUUO CS Ops as an industry-grade internal CS platform in seven phases, preserving human-only client email while shipping smart triage, operations automation, desk excellence, production pipeline, SOP library, analytics, and polish.

**Architecture:** Extend the existing Next.js App Router monolith (`app/`, `lib/`, Prisma/PostgreSQL, Gmail ingest, Ollama advisory AI). Each phase lands working, testable software. No microservice split. No client-facing portal.

**Tech Stack:** Next.js 16 App Router, Auth.js credentials, Prisma 7, PostgreSQL, Gmail Pub/Sub + adapters, in-process queues (Phase 4 → BullMQ), Ollama, Vitest, Playwright, pnpm.

## Global Constraints

- **Human-only client email:** Outbound mail to `customerEmail` may **only** occur in `replyToTicketAction` after a signed-in actor clicks **Send**. Workers, ingest, AI jobs, SLA jobs, and cron must never call `GmailAdapter.sendReply` or equivalent. Auto-ack and auto-respond are forbidden.
- Roles remain `ADMIN` and `CS_EXECUTIVE` only. Server enforcement in `lib/auth/guards.ts`, `lib/auth/authorization.ts`, `assertTicketAccess`.
- Ticket identity stays `(mailboxId, gmailThreadId)`. Do not auto-merge threads.
- Do not change `TicketStatus` enum meanings without a migration task. `DEFAULT_SLA_POLICIES` minutes unchanged unless a dedicated task says otherwise (MEDIUM first response stays 4 hours).
- Replies send only as `ticket.mailbox.address`. Never cross-send Client mail vs Portal mail.
- AI is advisory: never auto-send, auto-assign, auto-close actionable work, or override noise auto-close.
- Never log mail bodies, OAuth tokens, `AUTH_SECRET`, signed URLs, or suggested replies.
- Loading, empty, error, disabled/pending on every new screen and action.
- `pnpm release:check` must pass at the end of each phase.
- Do not rename npm/DB leftovers (`pixofix_cs_ops`, `support@pixofix.test`) as UI work.
- Read `node_modules/next/dist/docs/` before new App Router APIs.

## Program structure (seven phases)

| Phase | Plan file | Delivers |
|-------|-----------|----------|
| 1 | **This file** § Phase 1 | Human-only outbound guard, category labels, Apply AI triage, first-response UX |
| 2 | [2026-08-23-cs-ops-phase-2-operations-engine.md](./2026-08-23-cs-ops-phase-2-operations-engine.md) | SLA breach worker, in-app notifications, presence banners |
| 3 | [2026-08-23-cs-ops-phase-3-support-desk-excellence.md](./2026-08-23-cs-ops-phase-3-support-desk-excellence.md) | Intelligent desk, board view, take ticket, templates v2, activity, Ticket Management |
| 4 | [2026-08-23-cs-ops-phase-4-production-pipeline.md](./2026-08-23-cs-ops-phase-4-production-pipeline.md) | BullMQ, MinIO, ClamAV, Gmail hardening, ingest resilience |
| 5a | [2026-08-23-cs-ops-phase-5a-shift-handover.md](./2026-08-23-cs-ops-phase-5a-shift-handover.md) | Shift ticket handover + blocked sign-off |
| 5b | [2026-08-23-cs-ops-phase-5-sop-knowledge-base.md](./2026-08-23-cs-ops-phase-5-sop-knowledge-base.md) | `/sop` CS Ops library, wizard, ticket guidance |
| 6 | [2026-08-23-cs-ops-phase-6-analytics-admin.md](./2026-08-23-cs-ops-phase-6-analytics-admin.md) | `/analytics`, `/notice`, leave history |
| 7 | [2026-08-23-cs-ops-phase-7-polish-production.md](./2026-08-23-cs-ops-phase-7-polish-production.md) | Team profile polish, file manager, health, docs |

**Dependency order:** 1 → 2 → 3; 4 before 5a; **5a before 5b**; 2+3 before 6; 4+5+6 before 7.

**Codex handoff:** [2026-08-23-codex-handoff-phase-5-to-7.md](./2026-08-23-codex-handoff-phase-5-to-7.md) · prompt [2026-08-23-codex-agent-prompt.md](./2026-08-23-codex-agent-prompt.md)

## File structure (program-wide)

**Phase 1 — create**
- `docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md`
- `lib/tickets/domain/outbound-policy.ts`
- `lib/tickets/domain/category-labels.ts`
- `lib/tickets/domain/ai-category-map.ts`
- `tests/unit/outbound-policy.test.ts`
- `tests/unit/category-labels.test.ts`
- `tests/unit/ai-category-map.test.ts`
- `tests/integration/human-only-outbound.test.ts`

**Phase 1 — modify**
- `app/(protected)/tickets/actions.ts`
- `lib/tickets/server/ticket-service.ts` (add `updateTicketPriority`, `applyAiTriage`)
- `lib/tickets/server/presenters.ts`
- `app/components/ticket-forms.tsx` (ApplyAiTriageForm, FirstResponsePanel)
- `app/components/workspace-pages.tsx`
- `app/components/ticket-table.tsx`
- `tests/integration/tickets.test.ts`
- `tests/e2e/workspace.spec.ts`
- `AGENTS.md`

**Phases 2–7 file lists:** see each phase plan.

---

## Phase 1 — Trust layer and smart triage

**Phase goal:** Smart assistance with zero autonomous client email.

**Exit criteria:** `pnpm release:check`; integration test proves ingest creates no outbound Gmail; apply-triage and first-response e2e pass.

---

### Task 1: Human-only client email policy (spec + domain guard)

**Files:**
- Create: `docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md`
- Create: `lib/tickets/domain/outbound-policy.ts`
- Test: `tests/unit/outbound-policy.test.ts`
- Modify: `app/(protected)/tickets/actions.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `assertHumanInitiatedClientReply(input: { actorId: string; ticketId: string }): void` — throws if `actorId` is empty
  - `HUMAN_ONLY_CLIENT_EMAIL_POLICY` — string constant for docs/tests

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/outbound-policy.test.ts
import { describe, expect, it } from "vitest";
import { assertHumanInitiatedClientReply } from "../../lib/tickets/domain/outbound-policy";

describe("assertHumanInitiatedClientReply", () => {
  it("passes when actor and ticket are present", () => {
    expect(() =>
      assertHumanInitiatedClientReply({
        actorId: "user_1",
        ticketId: "ticket_1",
      }),
    ).not.toThrow();
  });

  it("rejects missing actor", () => {
    expect(() =>
      assertHumanInitiatedClientReply({ actorId: "", ticketId: "ticket_1" }),
    ).toThrow(/actor/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/outbound-policy.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/tickets/domain/outbound-policy.ts
export const HUMAN_ONLY_CLIENT_EMAIL_POLICY =
  "Outbound email to customers requires a signed-in actor and explicit Send.";

export function assertHumanInitiatedClientReply(input: {
  actorId: string;
  ticketId: string;
}): void {
  if (!input.actorId.trim()) {
    throw new Error("A signed-in actor is required to send a client reply.");
  }
  if (!input.ticketId.trim()) {
    throw new Error("A ticket id is required to send a client reply.");
  }
}
```

- [ ] **Step 4: Wire guard in reply action**

In `app/(protected)/tickets/actions.ts`, inside `replyToTicketAction`, after `requireUser()` and before `gmail.sendReply`:

```ts
assertHumanInitiatedClientReply({ actorId: actor.id, ticketId });
```

- [ ] **Step 5: Write spec doc**

Create `docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md` documenting: allowed path (`replyToTicketAction` only), forbidden paths (workers, ingest, cron), draft/suggest allowed, no auto-ack.

- [ ] **Step 6: Run unit test**

Run: `pnpm test tests/unit/outbound-policy.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md lib/tickets/domain/outbound-policy.ts tests/unit/outbound-policy.test.ts app/(protected)/tickets/actions.ts
git commit -m "feat: enforce human-only client email policy at reply action"
```

---

### Task 2: Integration test — ingest never sends client mail

**Files:**
- Create: `tests/integration/human-only-outbound.test.ts`
- Modify: `lib/gmail/fake.ts` (add send spy counter if not present)

**Interfaces:**
- Consumes: `ingestInboundEmail`, `FakeGmailAdapter`
- Produces: test proving `sendReply` call count stays 0 after ingest + worker job

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/human-only-outbound.test.ts
import { describe, expect, it } from "vitest";
import { getPrismaClient } from "../../lib/prisma";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import { processAiInsightJob } from "../../lib/jobs/processors";

describe("human-only outbound", () => {
  it("does not send Gmail replies during ingest or AI jobs", async () => {
    const prisma = getPrismaClient();
    // Use test helpers from tests/integration/tickets.test.ts for mailbox seed
    const sendReplyCalls: unknown[] = [];
    // Mock getGmailAdapter in test setup to record sendReply — follow pattern in tickets.test.ts

    const result = await ingestInboundEmail(prisma, {
      mailboxId: "…",
      gmailThreadId: "thread-human-only-1",
      gmailMessageId: "msg-human-only-1",
      subject: "Need revision",
      customerEmail: "client@example.com",
      fromAddress: "client@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Please fix the color.",
      sentAt: new Date(),
    });

    await processAiInsightJob({ ticketId: result.ticket.id });

    expect(sendReplyCalls).toHaveLength(0);
  });
});
```

Adapt mailbox seeding to match existing `tests/integration/tickets.test.ts` helpers.

- [ ] **Step 2: Run test — ensure it passes on current codebase**

Run: `pnpm test:integration tests/integration/human-only-outbound.test.ts`
Expected: PASS (documents current safe behavior)

- [ ] **Step 3: Commit**

```bash
git add tests/integration/human-only-outbound.test.ts
git commit -m "test: assert ingest and AI jobs never send client email"
```

---

### Task 3: Category display labels

**Files:**
- Create: `lib/tickets/domain/category-labels.ts`
- Test: `tests/unit/category-labels.test.ts`
- Modify: `lib/tickets/server/presenters.ts`, `app/components/ticket-table.tsx`

**Interfaces:**
- Consumes: `TicketCategory` from `lib/tickets/domain/category.ts`
- Produces: `categoryLabel(category: TicketCategory): string`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";

describe("categoryLabel", () => {
  it("maps internal enums to CS-friendly labels", () => {
    expect(categoryLabel("REVISION")).toBe("Retouching / Revision");
    expect(categoryLabel("NEW_ORDER")).toBe("New order / Delivery");
    expect(categoryLabel("OOO_BOUNCE")).toBe("OOO / Bounce");
  });
});
```

- [ ] **Step 2: Run test — verify FAIL**

Run: `pnpm test tests/unit/category-labels.test.ts`

- [ ] **Step 3: Implement**

```ts
// lib/tickets/domain/category-labels.ts
import type { TicketCategory } from "./category";

const LABELS: Record<TicketCategory, string> = {
  NEW_ORDER: "New order / Delivery",
  REVISION: "Retouching / Revision",
  APPROVAL: "Approval",
  FEEDBACK: "Feedback",
  COMMUNICATION: "General communication",
  SYSTEM_NOTIFICATION: "System notification",
  OOO_BOUNCE: "OOO / Bounce",
};

export function categoryLabel(category: TicketCategory): string {
  return LABELS[category];
}
```

- [ ] **Step 4: Add optional `categoryLabel` to `TicketRow`; render in table Category column**

- [ ] **Step 5: Run tests**

Run: `pnpm test tests/unit/category-labels.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git commit -m "feat: add CS-friendly category display labels"
```

---

### Task 4: Apply AI triage (human approval)

**Files:**
- Create: `lib/tickets/domain/ai-category-map.ts`
- Test: `tests/unit/ai-category-map.test.ts`
- Modify: `lib/tickets/server/ticket-service.ts`, `app/(protected)/tickets/actions.ts`, `app/components/ticket-forms.tsx`, `app/components/workspace-pages.tsx`

**Interfaces:**
- Consumes: latest `AiInsight` with `status === "READY"`
- Produces:
  - `mapAiCategoryToTicketCategory(raw: string): TicketCategory | null`
  - `updateTicketPriority(prisma, { ticketId, actor, priority, reason })` — recalculates SLA via `createSlaClock` / `applySlaStatusChange`
  - `applyAiTriage(prisma, { ticketId, actor, insightId })` — updates category (if mappable), priority, writes `auditLog` action `AI_TRIAGE_APPLIED`
  - `applyAiTriageAction` server action

- [ ] **Step 1: Write failing unit test for category map**

```ts
import { describe, expect, it } from "vitest";
import { mapAiCategoryToTicketCategory } from "../../lib/tickets/domain/ai-category-map";

describe("mapAiCategoryToTicketCategory", () => {
  it("maps revision-like AI labels", () => {
    expect(mapAiCategoryToTicketCategory("Retouching Error")).toBe("REVISION");
    expect(mapAiCategoryToTicketCategory("NEW_ORDER")).toBe("NEW_ORDER");
  });

  it("returns null for unknown labels", () => {
    expect(mapAiCategoryToTicketCategory("Unknown")).toBeNull();
  });
});
```

- [ ] **Step 2: Implement map + `updateTicketPriority` + `applyAiTriage` in ticket-service**

`applyAiTriage` must call `assertTicketAccess`, read insight, apply mappable fields only, never call Gmail.

- [ ] **Step 3: Write integration test**

```ts
it("applyAiTriage updates priority and writes audit log", async () => {
  // seed ticket + READY insight
  const updated = await applyAiTriage(prisma, {
    ticketId,
    actor: adminActor,
    insightId,
  });
  expect(updated.priority).toBe("HIGH");
});
```

Run: `pnpm test:integration tests/integration/tickets.test.ts -t applyAiTriage`

- [ ] **Step 4: Add `ApplyAiTriageForm` in ticket-forms.tsx**

Show diff preview (current category/priority vs insight). **Apply** button calls `applyAiTriageAction`. Loading/error states.

- [ ] **Step 5: Mount form in `TicketDetailView` AI panel when insight is READY**

- [ ] **Step 6: Commit**

```bash
git commit -m "feat: apply AI triage with human approval on ticket detail"
```

---

### Task 5: First-response UX (draft-only, no auto-send)

**Files:**
- Modify: `app/components/ticket-forms.tsx`, `app/components/workspace-pages.tsx`, `lib/tickets/server/presenters.ts`, `app/components/ticket-table.tsx`

**Interfaces:**
- Consumes: `ticket.firstRespondedAt`, latest `suggestedReply`
- Produces: `needsFirstResponse(ticket): boolean` — `actionable && !firstRespondedAt`
- UI: **First response** panel when `needsFirstResponse`; **Insert suggested reply** button pre-fills `ReplyForm` draft; desk/table pill **Needs first response**

- [ ] **Step 1: Write unit test for `needsFirstResponse`**

```ts
import { describe, expect, it } from "vitest";
import { needsFirstResponse } from "../../lib/tickets/domain/first-response";

describe("needsFirstResponse", () => {
  it("is true for actionable tickets without first response", () => {
    expect(
      needsFirstResponse({ actionable: true, firstRespondedAt: null }),
    ).toBe(true);
  });

  it("is false after first response", () => {
    expect(
      needsFirstResponse({
        actionable: true,
        firstRespondedAt: new Date(),
      }),
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Implement `lib/tickets/domain/first-response.ts`**

- [ ] **Step 3: Lift `ReplyForm` draft state or use `useImperativeHandle` / callback prop `onInsertDraft(text: string)` so First Response panel can insert suggested reply**

- [ ] **Step 4: Add pill to `TicketRow` and presenter fields**

- [ ] **Step 5: E2E — open ticket without first response, insert suggestion, verify draft populated, Send still required**

Run: `pnpm test:e2e tests/e2e/workspace.spec.ts -g "first response"`

- [ ] **Step 6: Update AGENTS.md** — document human-only email policy and first-response UX

- [ ] **Step 7: Run phase gate**

Run: `pnpm release:check`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git commit -m "feat: first-response draft UX without auto-send"
```

---

## Self-review (master plan)

**Spec coverage**
- Human-only email: Tasks 1–2 + global constraint + spec doc
- Apply AI triage: Task 4
- First-response without auto-ack: Task 5
- Category labels: Task 3
- Phases 2–7: separate plan files with per-task steps

**Placeholder scan:** No TBD steps in Phase 1 tasks.

**Type consistency:** `applyAiTriage`, `updateTicketPriority`, `categoryLabel`, `needsFirstResponse` names used consistently.

**Gaps vs original high-level plan:** OIDC, client portal, Mailgun, auto-ack explicitly excluded per user constraint.

---

## Execution handoff

**Plan complete.** Phase 1 is fully specified in this file. Phases 2–7 are in linked plan files with bite-sized tasks.

**Two execution options:**

1. **Subagent-Driven (recommended)** — Fresh subagent per task, review between tasks, fast iteration. Use superpowers:subagent-driven-development.

2. **Inline Execution** — Execute tasks in this session using superpowers:executing-plans with checkpoints after each phase.

**Which approach?**
