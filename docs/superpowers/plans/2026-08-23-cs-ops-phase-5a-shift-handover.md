# Phase 5a — Shift Ticket Handover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 1–4 complete. Spec: [2026-08-23-shift-ticket-handover-design.md](../specs/2026-08-23-shift-ticket-handover-design.md).

**Goal:** Executives can hand assigned open tickets to the **rostered incoming shift**. Handover is complete only after **Accept**. **Sign-off is impossible** while the executive still owns actionable non-CLOSED tickets or has a PENDING handover.

**Architecture:** New `TicketHandover` + items. Reassign `TicketAssignment.assigneeId` only on Accept. Incoming recipients from next `RosterSlot`. Sign-off throws in `signOff` even if the UI is skipped.

**Tech Stack:** Existing Next.js App Router, Prisma, Vitest integration (PGlite), Playwright.

## Global Constraints

- Inherit master plan. No Gmail send from handover.
- Roles remain `ADMIN` and `CS_EXECUTIVE`.
- `TicketAssignment` stays one row per ticket (`ticketId` unique). Update `assigneeId` on Accept; do not create a second row.
- Open work = `actionable === true` AND `status !== "CLOSED"` (includes `RESOLVED`).
- PENDING handover keeps tickets on `fromUserId`.
- Loading, empty, error, pending on every new screen/action.
- `pnpm release:check` at the end of this plan (or with Phase 5b if you ship both in one branch — still run after handover tasks).

## Files

- Create: `lib/handover/domain/open-work.ts`, `lib/handover/domain/incoming-shift.ts`, `lib/handover/domain/errors.ts`, `lib/handover/server/handover-service.ts`, `app/(protected)/workspace/handover/page.tsx`, `app/(protected)/workspace/handover/actions.ts`, `app/components/handover-workspace.tsx`, `tests/unit/incoming-shift.test.ts`, `tests/unit/open-work.test.ts`, `tests/integration/handover.test.ts`, `tests/e2e/handover.spec.ts`
- Modify: `prisma/schema.prisma`, `lib/tickets/server/assignment-service.ts`, `lib/tickets/server/ticket-activity.ts`, `lib/attendance/server/attendance-service.ts`, `lib/attendance/domain/errors.ts`, `app/components/header-identity.tsx`, `lib/auth/authorization.ts`, `lib/notifications/domain/dedupe-keys.ts`, `app/(protected)/workspace/[section]/page.tsx`, `AGENTS.md`

---

### Task 1: Schema

**Files:** Modify `prisma/schema.prisma`; new migration via `pnpm prisma migrate dev --name ticket_handover`

- [ ] **Step 1:** Add enum value `HANDOVER` to `TicketAssignmentSource`.
- [ ] **Step 2:** Add `TicketHandoverStatus` enum and models from the spec. Add User relations `handoversFrom` / `handoversTo`. Add `Shift.handovers`. Add `Ticket.handoverItems`.
- [ ] **Step 3:** `pnpm prisma:validate` and `pnpm db:migrate` (or test migrate).
- [ ] **Step 4:** Commit `feat: ticket handover schema`

---

### Task 2: Open-work and incoming-shift domain (TDD)

**Files:**
- Create: `lib/handover/domain/open-work.ts`, `lib/handover/domain/incoming-shift.ts`, `lib/handover/domain/errors.ts`
- Test: `tests/unit/open-work.test.ts`, `tests/unit/incoming-shift.test.ts`

**Produces:**

```ts
export function isOpenAssignedWork(ticket: {
  actionable: boolean;
  status: string;
}): boolean;

export function nextShiftAfter(shift: {
  id: string;
  startTime: string;
  endTime: string;
}): "morning" | "evening" | "night";
// Implement against real Shift rows: sort BASE_SHIFTS by startTime, pick the next.
export function incomingShiftId(
  shifts: Array<{ id: string; startTime: string; endTime: string }>,
  nowClockHhMm: string,
): string | null;
```

Use `isShiftRunningAt` from `lib/roster/domain/shift-clock.ts`. Incoming = the shift that **starts** at the current shift’s `endTime` (Morning 15:00 → Evening, Evening 23:00 → Night, Night 07:00 → Morning).

```ts
export const HANDOVER_ERRORS = {
  EMPTY: "Select at least one open ticket.",
  NOT_OWNER: "You can only hand over tickets assigned to you.",
  NOT_OPEN: "Closed tickets cannot be handed over.",
  NO_RECIPIENT: "Pick an executive rostered on the next shift.",
  NOT_INCOMING: "Recipient is not rostered on the incoming shift.",
  SELF: "You cannot hand over to yourself.",
  SUMMARY: "Add a handover summary.",
  PENDING_EXISTS: "This ticket is already in a pending handover.",
  NOT_PENDING: "This handover is no longer pending.",
  NOT_RECIPIENT: "Only the incoming executive can acknowledge this handover.",
  NOT_SENDER: "Only the sender can cancel this handover.",
  DECLINE_REASON: "Add a reason when declining.",
} as const;
```

- [ ] **Step 1:** Write unit tests for `isOpenAssignedWork`: NEW/OPEN/IN_PROGRESS/PENDING_CUSTOMER/ON_HOLD/RESOLVED + actionable true → true; CLOSED or actionable false → false.
- [ ] **Step 2:** Write unit tests for incoming shift at 14:59 → still Morning current, incoming Evening; at 15:00 current Evening incoming Night; at 23:00 current Night incoming Morning.
- [ ] **Step 3:** Implement until `pnpm test tests/unit/open-work.test.ts tests/unit/incoming-shift.test.ts` PASS.
- [ ] **Step 4:** Commit `feat: handover open-work and incoming-shift helpers`

---

### Task 3: Handover service (TDD)

**Files:**
- Create: `lib/handover/server/handover-service.ts`
- Modify: `lib/tickets/server/assignment-service.ts` — add `reassignTicket`
- Test: `tests/integration/handover.test.ts` (copy PGlite harness from `tests/integration/take-ticket.test.ts`)

**Produces:**

```ts
export async function listIncomingShiftExecutives(
  prisma: PrismaClient,
  input: { now?: Date; excludeUserId: string },
): Promise<Array<{ id: string; name: string; employeeId: string; present: boolean }>>;

export async function listHandoverEligibleTickets(
  prisma: PrismaClient,
  userId: string,
): Promise<Ticket[]>;

export function blocksSignOff(input: {
  openAssignedCount: number;
  pendingHandoverCount: number;
}): boolean; // true if either count > 0

export async function createHandover(prisma, {
  actor, toUserId, ticketIds, summary, now?,
}): Promise<TicketHandover>;

export async function acceptHandover(prisma, { actor, handoverId }): Promise<void>;
export async function declineHandover(prisma, { actor, handoverId, reason }): Promise<void>;
export async function cancelHandover(prisma, { actor, handoverId }): Promise<void>;

export async function reassignTicket(prisma, {
  actor, ticketId, assigneeId,
}): Promise<void>; // ADMIN only; cancel PENDING items for that ticket
```

**createHandover rules:** actor is CS_EXECUTIVE; every ticket assigned to actor, `isOpenAssignedWork`, not in another PENDING item; toUserId in `listIncomingShiftExecutives`; summary trimmed non-empty; create PENDING; **do not** change `TicketAssignment`; notify `toUserId`; audit `HANDOVER_CREATED`.

**acceptHandover rules:** actor.id === toUserId; status PENDING; in one transaction: set ACCEPTED + acceptedAt; for each item `ticketAssignment.update({ assigneeId: toUserId, source: "HANDOVER" })`; audit `TICKET_HANDED_OVER` details `{ ticketId, handoverId, fromUserId, toUserId }`; notify fromUser.

**declineHandover:** actor is toUser; reason required; status DECLINED; assignments unchanged; notify fromUser.

**signOff integration (Task 4):** not in this task.

Seed helpers: users CS_EXECUTIVE, Shift rows matching BASE_SHIFTS times, RosterWeek PUBLISHED, RosterSlot for incoming workDate, mailbox + ticket + assignment like take-ticket tests. AvailabilityInterval for `present: true`.

- [ ] **Step 1:** Failing tests: create stays PENDING and assignment unchanged; accept moves assignee; decline keeps assignee; second PENDING for same ticket throws; recipient not on incoming shift throws.
- [ ] **Step 2:** Implement service + `reassignTicket`.
- [ ] **Step 3:** `pnpm test:integration tests/integration/handover.test.ts` PASS.
- [ ] **Step 4:** Commit `feat: shift handover service with ack-gated reassignment`

---

### Task 4: Block sign-off

**Files:**
- Modify: `lib/attendance/domain/errors.ts` add `OPEN_WORK: "Sign off is blocked until every assigned ticket is closed or the incoming shift has acknowledged handover."`
- Modify: `lib/attendance/server/attendance-service.ts` `signOff` — before writing `signedOffAt`, if `blocksSignOff({ openAssignedCount: await countAssignedWorkTickets(...), pendingHandoverCount })` throw `ATTENDANCE_ERRORS.OPEN_WORK`.
- Modify: `getClockMenuState` to include `blocksSignOff: boolean` and keep `assignedTicketCount`.
- Modify: `app/components/header-identity.tsx` — when `blocksSignOff` or `assignedTicketCount > 0` **do not** allow confirm Sign off. Show **Cannot sign off** + Link to `/workspace/handover`. Remove “They stay on your queue after sign-off”.
- Test: extend `tests/integration/attendance-clock.test.ts` — assigned OPEN ticket → `signOff` throws; after CLOSED, sign-off works; PENDING handover (even if you also test count) throws.

- [ ] **Step 1:** Failing integration test.
- [ ] **Step 2:** Implement throw + UI gate.
- [ ] **Step 3:** Tests PASS.
- [ ] **Step 4:** Commit `feat: block sign-off until tickets are closed or handover is accepted`

---

### Task 5: Notifications + activity

**Files:**
- Modify: `lib/notifications/domain/dedupe-keys.ts` — `handoverReceivedKey`, `handoverAcceptedKey`, `handoverDeclinedKey`
- Modify: `lib/tickets/server/ticket-activity.ts` — add `TICKET_HANDED_OVER` to `ACTIVITY_ACTIONS`, kind `"ASSIGNMENT"`, title `"Handed over"` / `"Handover accepted"`
- Wire `notifyUser` in handover-service (if not already in Task 3)

- [ ] **Step 1:** Assert notification rows in integration tests.
- [ ] **Step 2:** Commit `feat: handover notifications and ticket activity`

---

### Task 6: UI + auth

**Files:**
- Create: `app/(protected)/workspace/handover/page.tsx`, `actions.ts`, `app/components/handover-workspace.tsx`
- Modify: `lib/auth/authorization.ts` — `"/workspace/handover": BOTH_ROLES` plus prefix in `requiredRolesForPath` (`pathname === "/workspace/handover" || startsWith`). Add nav item **Handover** for both workspace groups (executives need it daily).
- Modify: `app/(protected)/workspace/[section]/page.tsx` only if you route via `[section]`; **prefer dedicated** `app/(protected)/workspace/handover/page.tsx` so it is not ComingLater.

Actions: `createHandoverAction`, `acceptHandoverAction`, `declineHandoverAction`, `cancelHandoverAction` — `requireUser()`, role checks inside service.

UI states: loading, empty (no tickets / no incoming exec), error banner, pending buttons, “Waiting for acknowledgment” badge.

- [ ] **Step 1:** Authorization unit tests in `tests/unit/authorization.test.ts` for `/workspace/handover` both roles.
- [ ] **Step 2:** Build UI using existing panel/button classes from `assignment-board.tsx` / `support-desk.tsx`.
- [ ] **Step 3:** E2E `tests/e2e/handover.spec.ts`: executive A with assigned ticket cannot sign off; submits handover; B accepts; A can sign off. Use existing e2e login helpers.
- [ ] **Step 4:** Commit `feat: handover workspace and blocked sign-off UI`

---

### Task 7: Docs gate

- [ ] Update `AGENTS.md` routes table: `/workspace/handover` both roles; sign-off blocked; ack required.
- [ ] Run `pnpm release:check`. Fix failures.
- [ ] Commit `docs: document shift ticket handover`

## Exit criteria

- Sign-off throws and UI blocks while open assigned work or PENDING handover exists
- Accept is the only moment `assigneeId` changes for handover
- Recipients limited to incoming-shift roster
- Decline leaves assignment on sender
- No outbound Gmail
- `pnpm release:check` PASS (or remaining failures only in unfinished Phase 5b SOP — do not ship SOP UI until this gate is green)
