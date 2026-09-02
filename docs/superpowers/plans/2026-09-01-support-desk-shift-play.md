# Support Desk Shift Play Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/workspace/support-desk` as Shift Play (next-work stack + Admin floor) per [2026-09-01-support-desk-shift-play-design.md](../specs/2026-09-01-support-desk-shift-play-design.md), without turning the page into a ticket browser.

**Architecture:** Pure domain ranks and names the next step (`desk-play.ts`, `next-best-action.ts`). `loadDeskPlay` loads CLIENT_SUPPORT live My Tickets and the Claim queue in one transaction, then the page renders a role-split stack. Claim/Release keep `takeTicket` / `releaseTicket`. Human-only email is unchanged.

> **Later change (2026-09-01):** Open ticket is `/workspace/tickets/[id]` with no query. Ticket detail always starts on **Client details**. Task 6 (`?nba=` opens AI assist) is implementation history and must not be re-applied. Authoritative now: [2026-09-01-support-desk-shift-play-design.md](../specs/2026-09-01-support-desk-shift-play-design.md).

**Tech Stack:** Next.js App Router, Prisma, existing SLA/`evaluateSla`, Vitest unit + PGlite integration, Playwright e2e.

## Global Constraints

- User-visible copy: **Claim** not Take; **My Tickets** not Mine / My queue. Identifiers stay `takeTicket`, `view=mine`, source `SELF`.
- Pin `CLIENT_SUPPORT_WORKSTREAM` on every Play query. No Portal facet.
- No Gmail from this page. Insert-into-draft / Apply triage stay human-confirmed on detail.
- No bulk bar on the desk. Single-ticket Release on own live cards. Batch Release stays on Views.
- Do not add Next ticket / Play mode on ticket detail.
- Do not prune `support-desk-board.tsx` (stop linking only).
- Do not rename `takeTicket` / `view=mine`. Do not Socket.io. LLM why-polish is out (templates only).
- `assertTicketAccess` unchanged (Claim-first).
- Every task includes Global Constraints.

## File map

- Create: `lib/tickets/domain/desk-play.ts` — live predicate, clock remaining, rank, boost, cap 12, boost why templates
- Create: `lib/tickets/domain/next-best-action.ts` — page primary CTA + per-ticket tree
- Create: `tests/unit/desk-play.test.ts`
- Create: `tests/unit/next-best-action.test.ts`
- Create: `app/components/desk-play.tsx` — Shift Play UI (replaces `SupportDeskView` as the page body)
- Modify: `lib/clients/domain/time-zones.ts` — export `clientOfficeStatus` and `isClientOfficeClosing`
- Modify: `lib/tickets/server/dashboard.ts` — add `loadDeskPlay`
- Modify: `app/(protected)/workspace/[section]/page.tsx` — call `loadDeskPlay`, drop mailbox/work/layout/status desk controls
- Modify: `app/(protected)/workspace/[section]/loading.tsx` — stack skeleton
- Modify: `app/components/desk-refresh.tsx` — 10s interval; optional last-refreshed label stays in `desk-play.tsx`
- Modify: `app/components/support-desk.tsx` — thin re-export or delete usage (page imports `DeskPlayView`)
- Modify: `app/components/ticket-table.tsx`, `app/components/ticket-bulk-bar.tsx` — Claim copy (Views still uses these)
- Modify: `lib/sop/server/sop-seed.ts` — Mine/Take → My Tickets/Claim in SOP-CS-01..04 strings
- Modify: `app/(protected)/workspace/tickets/[ticketId]/page.tsx` — read `nba` searchParam
- Modify: `app/components/ticket-customer-panel.tsx` — open AI assist when `nba` is set
- Modify: `tests/integration/desk-dashboard.test.ts` — `loadDeskPlay`
- Modify: `tests/e2e/workspace.spec.ts` — Claim-first, no grouped table, no Portal facet
- Modify: `AGENTS.md` — Shift Play shipped on the route row when Task 7 lands

---

### Task 1: Play ranking domain

**Files:**
- Create: `lib/tickets/domain/desk-play.ts`
- Create: `tests/unit/desk-play.test.ts`
- Modify: `lib/clients/domain/time-zones.ts` (export closing/open helpers; do not change 09:00–17:00 constants)
- Test: `tests/unit/desk-play.test.ts`

**Interfaces:**
- Consumes: `evaluateSla` from `lib/tickets/domain/sla.ts`; `TicketCategory`; office minutes in `time-zones.ts`
- Produces:
  - `export const PLAY_LIST_CAP = 12`
  - `export type PlayBoostSignal = "UNREAD_INBOUND" | "MISSING_DUE" | "TIMEZONE_CLOSING" | "HOUSE"`
  - `export type PlayRankInput` (id, createdAt, firstResponseDueAt, resolutionDueAt, firstRespondedAt, clientDueAt, unreadInbound, category, houseAccount, ianaTimeZone)
  - `export function isLiveDeskStatus(status: TicketStatus): boolean` — `NEW` or `OPEN`
  - `export function clockRemainingMs(input: PlayRankInput, now: Date): number`
  - `export function rankPlayList(inputs: PlayRankInput[], now: Date): PlayRankInput[]`
  - `export function applyPlayBoosts(ranked: PlayRankInput[], now: Date): PlayRankInput[]`
  - `export function capPlayList<T>(rows: T[]): { items: T[]; remainder: number }`
  - `export function boostWhy(input: PlayRankInput, now: Date): string | null` — templates: `Unread inbound`, `Missing client due`, `Client office closing`, `House account`
  - `export function isClientOfficeClosing(now: Date, iana: string): boolean` (re-export or wrap time-zones)

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/desk-play.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  applyPlayBoosts,
  boostWhy,
  capPlayList,
  clockRemainingMs,
  isLiveDeskStatus,
  rankPlayList,
} from "../../lib/tickets/domain/desk-play";
import type { PlayRankInput } from "../../lib/tickets/domain/desk-play";

const now = new Date("2026-09-01T08:00:00.000Z"); // 14:00 Dhaka Tuesday-ish; tests that need TZ pass explicit iana+now

function ticket(partial: Partial<PlayRankInput> & Pick<PlayRankInput, "id">): PlayRankInput {
  return {
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z"),
    resolutionDueAt: new Date("2026-09-02T08:00:00.000Z"),
    firstRespondedAt: null,
    clientDueAt: null,
    unreadInbound: false,
    category: "COMMUNICATION",
    houseAccount: false,
    ianaTimeZone: null,
    ...partial,
  };
}

describe("isLiveDeskStatus", () => {
  it("treats only New and Open as live", () => {
    expect(isLiveDeskStatus("NEW")).toBe(true);
    expect(isLiveDeskStatus("OPEN")).toBe(true);
    expect(isLiveDeskStatus("PENDING_CUSTOMER")).toBe(false);
    expect(isLiveDeskStatus("ON_HOLD")).toBe(false);
    expect(isLiveDeskStatus("RESOLVED")).toBe(false);
  });
});

describe("clockRemainingMs", () => {
  it("uses first-response due when firstRespondedAt is null", () => {
    const row = ticket({
      id: "a",
      firstResponseDueAt: new Date("2026-09-01T09:00:00.000Z"),
    });
    expect(clockRemainingMs(row, now)).toBe(60 * 60 * 1000);
  });

  it("uses the sooner of SLA and clientDueAt", () => {
    const row = ticket({
      id: "a",
      firstRespondedAt: now,
      resolutionDueAt: new Date("2026-09-01T12:00:00.000Z"),
      clientDueAt: new Date("2026-09-01T09:00:00.000Z"),
    });
    expect(clockRemainingMs(row, now)).toBe(60 * 60 * 1000);
  });

  it("ignores clientDueLabel-only (null clientDueAt)", () => {
    const row = ticket({
      id: "a",
      firstResponseDueAt: new Date("2026-09-01T10:00:00.000Z"),
      clientDueAt: null,
    });
    expect(clockRemainingMs(row, now)).toBe(2 * 60 * 60 * 1000);
  });
});

describe("rankPlayList", () => {
  it("sorts most overdue first, then soonest remaining", () => {
    const ranked = rankPlayList(
      [
        ticket({ id: "later", firstResponseDueAt: new Date("2026-09-01T11:00:00.000Z") }),
        ticket({ id: "overdue", firstResponseDueAt: new Date("2026-09-01T07:00:00.000Z") }),
        ticket({ id: "soon", firstResponseDueAt: new Date("2026-09-01T09:00:00.000Z") }),
      ],
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["overdue", "soon", "later"]);
  });

  it("tie-breaks older createdAt then id", () => {
    const due = new Date("2026-09-01T09:00:00.000Z");
    const ranked = rankPlayList(
      [
        ticket({ id: "b", createdAt: new Date("2026-09-01T00:02:00.000Z"), firstResponseDueAt: due }),
        ticket({ id: "a", createdAt: new Date("2026-09-01T00:02:00.000Z"), firstResponseDueAt: due }),
        ticket({ id: "old", createdAt: new Date("2026-09-01T00:01:00.000Z"), firstResponseDueAt: due }),
      ],
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["old", "a", "b"]);
  });
});

describe("applyPlayBoosts", () => {
  it("never puts a non-breached boost above a breached ticket", () => {
    const ranked = applyPlayBoosts(
      rankPlayList(
        [
          ticket({ id: "ok-unread", unreadInbound: true, firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z") }),
          ticket({ id: "breach", firstResponseDueAt: new Date("2026-09-01T07:00:00.000Z") }),
        ],
        now,
      ),
      now,
    );
    expect(ranked.map((row) => row.id)).toEqual(["breach", "ok-unread"]);
  });

  it("promotes at most three non-breached boosts, unread before house", () => {
    const later = new Date("2026-09-01T12:00:00.000Z");
    const ranked = applyPlayBoosts(
      rankPlayList(
        [
          ticket({ id: "plain", firstResponseDueAt: later }),
          ticket({ id: "house", houseAccount: true, firstResponseDueAt: later }),
          ticket({ id: "unread", unreadInbound: true, firstResponseDueAt: later }),
        ],
        now,
      ),
      now,
    );
    expect(ranked[0]?.id).toBe("unread");
    expect(ranked[1]?.id).toBe("house");
  });

  it("does not missing-due boost Communication", () => {
    expect(
      boostWhy(
        ticket({ id: "c", category: "COMMUNICATION", clientDueAt: null }),
        now,
      ),
    ).toBeNull();
    expect(
      boostWhy(ticket({ id: "n", category: "NEW_ORDER", clientDueAt: null }), now),
    ).toBe("Missing client due");
  });
});

describe("capPlayList", () => {
  it("keeps 12 and reports remainder", () => {
    const { items, remainder } = capPlayList(
      Array.from({ length: 15 }, (_, i) => i),
    );
    expect(items).toHaveLength(12);
    expect(remainder).toBe(3);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test tests/unit/desk-play.test.ts`

Expected: FAIL (module not found)

- [ ] **Step 3: Export timezone helpers**

In `lib/clients/domain/time-zones.ts`, export:

```ts
export function clientOfficeStatus(
  now: Date,
  iana: string,
): ClientTimeZoneStatus {
  return zoneStatus(now, iana);
}

export function isClientOfficeClosing(now: Date, iana: string): boolean {
  if (clientOfficeStatus(now, iana) !== "open") {
    return false;
  }
  const parts = localParts(now, iana);
  const minutes = parts.hour * 60 + parts.minute;
  return minutes >= OPEN_END_MINUTES - 2 * 60 && minutes < OPEN_END_MINUTES;
}
```

Keep `localParts` / `zoneStatus` as they are (same file). Add a unit assertion in `desk-play.test.ts` or existing time-zone tests if one exists: weekday 16:00 local is closing; 14:00 is not.

- [ ] **Step 4: Implement `desk-play.ts`**

```ts
import { isClientOfficeClosing } from "../../clients/domain/time-zones";
import type { TicketCategory } from "./category";
import type { TicketStatus } from "./status";

export const PLAY_LIST_CAP = 12;

export type PlayBoostSignal =
  | "UNREAD_INBOUND"
  | "MISSING_DUE"
  | "TIMEZONE_CLOSING"
  | "HOUSE";

const SIGNAL_RANK: PlayBoostSignal[] = [
  "UNREAD_INBOUND",
  "MISSING_DUE",
  "TIMEZONE_CLOSING",
  "HOUSE",
];

const WHY: Record<PlayBoostSignal, string> = {
  UNREAD_INBOUND: "Unread inbound",
  MISSING_DUE: "Missing client due",
  TIMEZONE_CLOSING: "Client office closing",
  HOUSE: "House account",
};

export type PlayRankInput = {
  id: string;
  createdAt: Date;
  firstResponseDueAt: Date;
  resolutionDueAt: Date;
  firstRespondedAt: Date | null;
  clientDueAt: Date | null;
  unreadInbound: boolean;
  category: TicketCategory;
  houseAccount: boolean;
  ianaTimeZone: string | null;
};

export function isLiveDeskStatus(status: TicketStatus): boolean {
  return status === "NEW" || status === "OPEN";
}

export function clockRemainingMs(input: PlayRankInput, now: Date): number {
  const slaDue = input.firstRespondedAt
    ? input.resolutionDueAt
    : input.firstResponseDueAt;
  const deadlines = [slaDue.getTime()];
  if (input.clientDueAt) {
    deadlines.push(input.clientDueAt.getTime());
  }
  return Math.min(...deadlines) - now.getTime();
}

export function rankPlayList(
  inputs: PlayRankInput[],
  now: Date,
): PlayRankInput[] {
  return [...inputs].sort((left, right) => {
    const delta = clockRemainingMs(left, now) - clockRemainingMs(right, now);
    if (delta !== 0) {
      return delta;
    }
    const created = left.createdAt.getTime() - right.createdAt.getTime();
    if (created !== 0) {
      return created;
    }
    return left.id.localeCompare(right.id);
  });
}

function winningSignal(
  input: PlayRankInput,
  now: Date,
): PlayBoostSignal | null {
  if (input.unreadInbound) {
    return "UNREAD_INBOUND";
  }
  if (
    (input.category === "NEW_ORDER" || input.category === "REVISION") &&
    !input.clientDueAt
  ) {
    return "MISSING_DUE";
  }
  if (input.ianaTimeZone && isClientOfficeClosing(now, input.ianaTimeZone)) {
    return "TIMEZONE_CLOSING";
  }
  if (input.houseAccount) {
    return "HOUSE";
  }
  return null;
}

export function boostWhy(input: PlayRankInput, now: Date): string | null {
  const signal = winningSignal(input, now);
  return signal ? WHY[signal] : null;
}

export function applyPlayBoosts(
  ranked: PlayRankInput[],
  now: Date,
): PlayRankInput[] {
  const breached: PlayRankInput[] = [];
  const rest: PlayRankInput[] = [];
  for (const row of ranked) {
    if (clockRemainingMs(row, now) < 0) {
      breached.push(row);
    } else {
      rest.push(row);
    }
  }
  const boostable = rest
    .filter((row) => winningSignal(row, now))
    .sort((left, right) => {
      const leftRank = SIGNAL_RANK.indexOf(winningSignal(left, now)!);
      const rightRank = SIGNAL_RANK.indexOf(winningSignal(right, now)!);
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return clockRemainingMs(left, now) - clockRemainingMs(right, now);
    })
    .slice(0, 3);
  const boostIds = new Set(boostable.map((row) => row.id));
  const unboosted = rest.filter((row) => !boostIds.has(row.id));
  return [...breached, ...boostable, ...unboosted];
}

export function capPlayList<T>(rows: T[]): { items: T[]; remainder: number } {
  if (rows.length <= PLAY_LIST_CAP) {
    return { items: rows, remainder: 0 };
  }
  return {
    items: rows.slice(0, PLAY_LIST_CAP),
    remainder: rows.length - PLAY_LIST_CAP,
  };
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test tests/unit/desk-play.test.ts`

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add lib/tickets/domain/desk-play.ts tests/unit/desk-play.test.ts lib/clients/domain/time-zones.ts
git commit -m "feat: rank Support Desk Play by the hotter clock"
```

---

### Task 2: Next-best-action tree

**Files:**
- Create: `lib/tickets/domain/next-best-action.ts`
- Create: `tests/unit/next-best-action.test.ts`

**Interfaces:**
- Consumes: `clockRemainingMs`, `PlayRankInput`, `isLiveDeskStatus` from Task 1; `DeskOps["clockAction"]` conceptually (`"present" | "signOff" | "signedOff" | "unavailable" | "hidden"`)
- Produces:
  - `export type NextBestActionKind` — the ten kinds in the spec
  - `export type NextBestAction = { kind: NextBestActionKind; sopCode: string | null; reason: string }`
  - `export function pagePrimaryKind(input: { clockAction: string; incomingHandovers: number; blocksSignOff: boolean; liveCount: number }): NextBestActionKind | null`
  - `export function ticketNextBestAction(input: PlayRankInput & { status: TicketStatus; hasFiles: boolean }, now: Date): NextBestAction`
  - `export function claimAllowed(clockAction: string): boolean` — true only when `clockAction === "signOff"` (on shift, Present already pressed)

Page order: Present (`clockAction === "present"`) beats Accept handover (`incomingHandovers > 0`) beats live Play. `BLOCKED_SIGNOFF` is the page kind only when `blocksSignOff && liveCount === 0`. Signed off / unavailable → no Claim push (`claimAllowed` false).

Ticket first-match: `SEND_FIRST_RESPONSE` if `!firstRespondedAt` → SOP-CS-01; `SET_CLIENT_DUE` if New order/Revision and no `clientDueAt` → SOP-CS-01; `REVIEW_FILES` if New order/Revision and `hasFiles` → SOP-CS-03; `WARN_OR_CHASE` if `clockRemainingMs <= 60 * 60 * 1000` → SOP-CS-02; `SEND_DELIVERY_REPLY` if status OPEN and (New order or Revision) and `firstRespondedAt` → SOP-CS-02; else `OPEN_TICKET`.

- [ ] **Step 1: Write failing tests** in `tests/unit/next-best-action.test.ts` covering: Present beats handover; handover beats live; sign-off blocked is not primary while liveCount > 0; liveCount 0 + blocksSignOff → `BLOCKED_SIGNOFF`; `claimAllowed("present")` false; `claimAllowed("signOff")` true; ticket tree first-match order as above.

- [ ] **Step 2: Run** `pnpm test tests/unit/next-best-action.test.ts` — Expected: FAIL

- [ ] **Step 3: Implement** `next-best-action.ts` to match those tests (no LLM).

- [ ] **Step 4: Run** `pnpm test tests/unit/next-best-action.test.ts tests/unit/desk-play.test.ts` — Expected: PASS

- [ ] **Step 5: Commit** `feat: name Support Desk next-best-action from SOP tree`

---

### Task 3: `loadDeskPlay` loader

**Files:**
- Modify: `lib/tickets/server/dashboard.ts`
- Modify: `tests/integration/desk-dashboard.test.ts`

**Interfaces:**
- Consumes: `buildTicketListWhere`, `listReadCursorsForTickets` / `hasUnreadInbound`, `loadDeskOps`, Task 1–2, `CLIENT_SUPPORT_WORKSTREAM`, `ianaTimeZone` from clients normalize
- Produces:
  - `export type DeskPlayRow` — id, number, subject, customerEmail, clientInternalName, category, status, assigneeId, clockRemainingMs, officeStatus `"open" | "sleeping" | null`, nba: NextBestAction, boostWhy: string | null, hasFiles: boolean
  - `export type DeskPlayFloor` — presence tally (reuse `DeskPresenceTally`), queueSize, hotQueueCount (unassigned overdue or due ≤ 2h), handoverBatchesToday, flags: `{ kind: "overloaded" | "idle-with-queue" | "missing-coverage"; label: string }[]`, people: `{ userId, name, liveCount, presence }[]`
  - `export type DeskPlay = { ops: DeskOps; liveItems: DeskPlayRow[]; liveTotal: number; liveRemainder: number; waitingOnCustomer: number; claimItems: DeskPlayRow[]; claimTotal: number; claimRemainder: number; floor: DeskPlayFloor | null; refreshedAt: Date }`
  - `export async function loadDeskPlay(prisma, actor: TicketActor, options?: { now?: Date }): Promise<DeskPlay>`

Loader rules:

- Always pin `workstream: CLIENT_SUPPORT_WORKSTREAM`, `actionable: true`.
- Live query: assignee = actor.id, status in NEW/OPEN. Rank+boost+cap 12. `liveTotal` is the un-capped count.
- Waiting: assignee = actor.id, status in PENDING_CUSTOMER/ON_HOLD, same workstream.
- Claim query: unassigned, status in NEW/OPEN. Rank+boost+cap 12.
- Fetch at most 100 candidates per list to rank, plus a `count()` for totals.
- Unread: `listReadCursorsForTickets` + `hasUnreadInbound` (same as desk tables).
- `hasFiles`: ticket has `fileLinks` length > 0 or attachments count > 0 (use `_count` / existing TicketFileLink relation).
- Admin (`actor.role === "ADMIN"`): also load floor via existing `loadDeskOps` fields + per-executive live counts for on-shift people. Flag overloaded if live ≥ 8; idle-with-queue if that person is Present, live 0, queueSize > 0; missing-coverage if no Online/Busy/On Break. `floor` is null for executives.
- Admin is not “pushed” to Claim: still return `claimItems` (queue peek). Do not set a page kind of `CLAIM_UNASSIGNED` for Admin in the UI task.
- Keep `loadDeskDashboard` exported until the page stops calling it (delete call in Task 4; leave the function this task if still used by tests, then switch tests here).

- [ ] **Step 1: Add integration tests** to `tests/integration/desk-dashboard.test.ts` (or rename file to `desk-play.test.ts` and update imports — prefer keeping the file name to reduce churn): `loadDeskPlay` excludes `ORDER_DESK`; live list is assignee-scoped; unassigned rows are returned for Claim; Admin `floor` is non-null; executive `floor` is null.

Reuse existing ingest helpers in that file. Pin `now` as today.

- [ ] **Step 2: Run** `pnpm test:integration tests/integration/desk-dashboard.test.ts` — Expected: FAIL (`loadDeskPlay` missing)

- [ ] **Step 3: Implement `loadDeskPlay`** in `dashboard.ts` in one `$transaction` where counts allow; ranking stays in memory after fetch.

- [ ] **Step 4: Run** `pnpm test:integration tests/integration/desk-dashboard.test.ts` — Expected: PASS (keep existing take/release tests in that file green, or move them if they only targeted counters)

- [ ] **Step 5: Commit** `feat: load Support Desk Play payload`

---

### Task 4: Shift Play UI

**Files:**
- Create: `app/components/desk-play.tsx`
- Modify: `app/(protected)/workspace/[section]/page.tsx`
- Modify: `app/(protected)/workspace/[section]/loading.tsx`
- Modify: `app/components/desk-refresh.tsx` (interval `10_000`)
- Modify: `app/components/support-desk.tsx` — stop rendering grouped table/board/chips; either re-export `DeskPlayView` or have the page import `desk-play.tsx` directly

**Interfaces:**
- Consumes: `DeskPlay` from Task 3; `pagePrimaryKind`, `claimAllowed` from Task 2; `takeTicketAction`, `releaseTicketAction`
- Produces: `DeskPlayView` React server-compatible tree (client islands only for Claim/Release forms and refresh)

UI:

- `DeskRefresh` 10s. Show “Updated just now” (client `time` from `refreshedAt`). No Live pulse.
- Executive stack: banners for every applicable blocker; Recommended card = page CTA if `pagePrimaryKind` is Present / Accept handover / Blocked sign-off, else liveItems[0]; Up next = remaining liveItems; waiting count link to `/workspace/tickets`; Claim queue **only if liveTotal === 0** (ignore `view=unassigned` as a force-show for executives except as a deep link: if `view=unassigned`, show Claim queue as the list even when liveTotal > 0, but do not change Recommended away from live work). Admin: floor strip + who/load + queue peek (openable links) + Assignment link; personal Play only if liveTotal > 0.
- Recommended/live card: number, client or customerEmail, Type (`categoryLabel`), clock label (relative remaining / overdue), Open/Sleeping when `officeStatus` set, NBA step + sopCode, boostWhy, **Open ticket** → `/workspace/tickets/[id]?nba=${kind}` for live own tickets. Executives: Claim-first on claim rows (no number/subject links; button **Claim** posting `takeTicketAction`). **Release** on own live cards posting `releaseTicketAction`. Disable Claim when `!claimAllowed(ops.clockAction)`. Pending: disable buttons. `aria-live` via existing `actionErrorMessage` / `PendingButton`.
- Empty on shift, liveTotal 0, claimTotal 0: “You’re clear” + waiting count.
- Present CTA: point at the header profile chip; copy must not equal the header’s “No shift to clock in” string.
- Do not render Portal, Work vs Noise, status tabs, grouped `<details>`, board link, bulk bar, updates feed, Open/Pending/Solved cards.

Loading skeleton: blockers strip + one tall recommended card + list rows (no 3-stat grid, no chips, no right rail).

- [ ] **Step 1: Change `desk-refresh.tsx` interval to 10000.** Grep tests for `5000` / `DeskRefresh` and update.

- [ ] **Step 2: Implement `DeskPlayView` and wire `page.tsx`.** Drop mailbox/work/layout/status from the support-desk branch. Keep `view=mine` default for executives and `view=unassigned` as Claim peek. Assigned-task redirect unchanged.

- [ ] **Step 3: Update loading.tsx** to the stack skeleton (`aria-busy="true"`).

- [ ] **Step 4: Run** `pnpm typecheck` and `pnpm test tests/unit/workspace-shell-layout.test.ts` — Expected: PASS (update any snapshot that required desk-groups markup)

- [ ] **Step 5: Commit** `feat: render Support Desk as Shift Play`

---

### Task 5: Claim / My Tickets copy

**Files:**
- Modify: `app/components/ticket-table.tsx` (`TAKE_TO_OPEN` → `"Claim this ticket to open it"`; button **Claim**; column header **Claim**)
- Modify: `app/components/ticket-bulk-bar.tsx` (button **Claim**)
- Modify: `lib/sop/server/sop-seed.ts` (Mine → My Tickets, Take → Claim in SOP-CS-01..04 step titles/bodies)
- Modify: tests that `getByRole("button", { name: "Take" })` or `Take this ticket to open it`

**Interfaces:**
- Consumes: existing `takeTicketAction`
- Produces: user-visible Claim everywhere those files render

Do not rename `takeTicket`. Do not change Views bulk behavior.

- [ ] **Step 1: Update strings and SOP seed copy.**

- [ ] **Step 2: Run** `pnpm test tests/unit/ticket-presenters.test.ts` and e2e locators compile; `rg "Take this ticket" tests` should be empty.

- [ ] **Step 3: Commit** `fix: say Claim and My Tickets in operator copy`

---

### Task 6: `?nba=` opens AI assist (historical — do not re-apply)

**Files:**
- Modify: `app/(protected)/workspace/tickets/[ticketId]/page.tsx` — accept `searchParams.nba`
- Modify: `app/components/ticket-detail-workspace.tsx` — pass `nba` into `TicketCustomerPanel`
- Modify: `app/components/ticket-customer-panel.tsx` — on mount, if `nba` is a `NextBestActionKind`, `setActiveApp("ai")` and `setTicketRailPanelOpen(TICKET_CONTEXT_DRAWER_KEY, true)`
- Test: `tests/unit/workspace-shell-layout.test.ts` or a small `tests/unit/ticket-nba-query.test.ts` that `isNextBestActionKind` accepts `SEND_FIRST_RESPONSE` and rejects `javascript:alert(1)`

**Interfaces:**
- Consumes: `NextBestActionKind` from Task 2
- Produces: `export function isNextBestActionKind(value: string): value is NextBestActionKind` in `next-best-action.ts`

Do not add a Next ticket control. Do not auto-send. Composer unchanged.

- [ ] **Step 1: Add `isNextBestActionKind` + unit test.**

- [ ] **Step 2: Thread `nba` from the page to the customer panel; open AI app when valid.**

- [ ] **Step 3: Run** `pnpm test tests/unit/next-best-action.test.ts` and `pnpm typecheck` — Expected: PASS

- [ ] **Step 4: Commit** `feat: open AI assist from Support Desk nba query`

---

### Task 7: E2E, AGENTS shipped note, release check

**Files:**
- Modify: `tests/e2e/workspace.spec.ts`
- Modify: `AGENTS.md` route row — remove “not yet implemented”; describe Shift Play as the running page; critical path Support Desk: `desk-play.tsx`, `loadDeskPlay`, `desk-play.ts`, `next-best-action.ts` (keep `assertTicketAccess` / Claim-first)
- Modify: spec Status line to Implemented after the page ships (same commit)

**E2E cases (Playwright, reuse existing login helpers):**

1. Executive Support Desk shows heading Support Desk, no “Portal”, no grouped “New” details table, no “Live queue”.
2. Unassigned peek: `Claim this ticket to open it` and button **Claim** (update the existing Take-first test).
3. Admin Support Desk shows Assignment link and coverage copy (queue / presence); no requirement for Open/Pending/Solved cards.

- [ ] **Step 1: Rewrite the desk e2e assertions.**

- [ ] **Step 2: Run** `pnpm test:e2e tests/e2e/workspace.spec.ts` — Expected: PASS

- [ ] **Step 3: Run** `pnpm release:check` — Expected: PASS

- [ ] **Step 4: Update AGENTS.md + spec Status to Implemented.**

- [ ] **Step 5: Commit** `docs: mark Support Desk Shift Play shipped`

- [ ] **Step 6: Run codebase-alignment-auditor** (docs + routes + critical path now match the UI).

---

## Spec coverage

| Spec section | Task |
|---|---|
| Ranking / boost / cap 12 | 1 |
| Blockers + NBA tree + Claim until Present | 2, 4 |
| loadDeskPlay, CLIENT_SUPPORT pin, Admin floor flags | 3, 4 |
| Stack / Admin layout, cut grouped table, 10s refresh | 4 |
| Claim / My Tickets copy, SOP seed | 5 |
| `?nba=` AI assist | 6 |
| E2E + AGENTS | 7 |
| Out of scope (Play-on-detail, Socket.io, prune board, LLM why) | Global Constraints — no task |

## Placeholder scan

No TBD. LLM why-polish explicitly out. `support-desk-board.tsx` unlinked, not deleted.
