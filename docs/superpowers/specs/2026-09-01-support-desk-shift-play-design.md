# TUUO CS Ops Support Desk Shift Play Design

Date: 2026-09-01  
Last updated: 2026-09-02  
Status: Implemented

This file is **authoritative for `/workspace/support-desk`** except the always-on Claim rail and executive Release reason, which follow [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md), and the Claim Client / Portal switch plus mixed workstreams, which follow [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (**paused**: client-support only). Where it disagrees with [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md), this file wins. The 08-26 spec is shipped-history for the retired grouped dashboard.

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md) (ingest, mailboxes, ticket identity), [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md) (Views), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md) (assign-other), [2026-08-23-shift-ticket-handover-design.md](./2026-08-23-shift-ticket-handover-design.md) and [2026-08-31-handover-workspace-chrome-design.md](./2026-08-31-handover-workspace-chrome-design.md) (handover), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md) (ticket chrome; no Skip / Next ticket on detail), [2026-08-23-cs-ops-sop-content.md](./2026-08-23-cs-ops-sop-content.md) (SOP-CS-01..04), [2026-08-23-human-only-client-email-policy.md](./2026-08-23-human-only-client-email-policy.md). Industry evidence: [docs/research/2026-09-01-support-desk-shift-play.md](../../research/2026-09-01-support-desk-shift-play.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Goal

Rebuild `/workspace/support-desk` as the post-login **Shift Play** home: one screen that answers “what do I do now?” for a shift-based, email-first CS floor.

- **CS executive:** clear shift blockers, then work the hottest live **My Tickets**, with the **Claim** rail always on the right.
- **Admin:** see the floor (coverage, queue, load, today’s handovers, advisory flags, recent releases) and, if they hold live tickets, the same personal Play stack.

This page is not a ticket browser, not Assignment, not Handover, and not ticket detail. `/workspace/tickets` stays the exhaustive Views workspace. Assign-other stays on `/workspace/assignment`. Reply / Insert draft / Send stay on ticket detail. The `cs.datadesh` order intake hub must not leak onto this page.

## Product language

User-visible copy:

- **My Tickets** — live and waiting work assigned to the actor. Not a saved View. Query `view=mine` is a deep link into Play.
- **Claim** — the actor assigns an unassigned ticket to themselves. Replaces the label **Take**.
- **Claim-first** — executives may see Unassigned rows in order to Claim them; number and subject are not links. `assertTicketAccess` still denies an unclaimed ticket at detail.

Internal identifiers stay: `takeTicket`, `takeTicketAction`, `view=mine`, assignment source `SELF`. SOP seed copy, UI chrome, and e2e locators change at implementation.

Follower-only executives still cannot Claim, send a public reply, or edit fields.

## What this page is not

- Ticket Views (saved filters, tags, Following, pagination, bulk including tag add/remove).
- Assignment kanban (Admin drag onto Present: Online / Busy / On Break).
- Handover compose / accept UI (this page only links there).
- Ticket detail composer, Submit as, or Zendesk Play “Next ticket” (08-31 footer stays “No Skip / Next ticket”).
- A report: no Open / Pending / Solved volume cards, no attention chips that do not filter the list.

## Workstream

Play loads both `CLIENT_SUPPORT` and `ORDER_DESK`. **My Tickets** and the Admin floor stay mixed. The Claim **Queue / Queue peek** uses Assignment’s Client / Portal segmented switch (`queuedTicketsForMailbox`). Auto-assign (`drainQueue`) still drains `CLIENT_SUPPORT` only. Authoritative: [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md).

## Roles

Unchanged assignment rules ([assignment.ts](../../../lib/tickets/domain/assignment.ts) `rolesAssignableBySource`):

- **Claim** (`SELF`) — `ADMIN` and `CS_EXECUTIVE`; must target the actor.
- **Assign-other** (`ADMIN`) — Admin only, Present (Online / Busy / On Break), on Assignment. Not on this page.
- `drainQueue` still never auto-assigns an Admin.

Authorization stays server-side. Hiding Claim is not authorization.

Admin is not pushed to Claim when idle. They may still Claim from the queue peek. Routing another person is Assignment.

## Ranking

**Live work** — assigned to the actor, either workstream, `actionable === true`, status `NEW` or `OPEN`.

**Clock remaining** at `now`:

- Active SLA deadline = `firstResponseDueAt` if `firstRespondedAt` is null, else `resolutionDueAt`. Use `evaluateSla` so paused milliseconds already baked into those stamps apply. Live statuses are not SLA-paused.
- Client deadline = `clientDueAt` when set. `clientDueLabel` without a parsed instant does not rank.
- Ticket clock = the sooner of the deadlines that exist. If both are in the past, the more overdue (larger negative remaining) sorts first.
- Sort: overdue first (most overdue first), then soonest remaining. Tie-break: older `createdAt`, then ticket id.

**Play list** after page-level blockers:

1. Rank live My Tickets by clock.
2. Apply AI boost.
3. Cap **12** (Recommended is rank 1; Up next is ranks 2–12). Remainder is “N more on Ticket Views”.
4. Pending / On hold are not Play rows — a count linking to Views. Solved / Closed never appear on Play.
5. Rank Unassigned Work (`actionable`, no assignee) by the same clock. The **Claim rail** always lists that ranked set per Client / Portal tab (cap 12 each), including while live My Tickets is showing. Executives: Claim-first (no open until Claim). Admin: rows may open.

Followed tickets are not Play rows. Following stays on Views.

### AI boost (not a shuffle)

Eligible signals, highest first:

1. `UNREAD_INBOUND` — same `hasUnreadInbound` / `TicketReadCursor` as desk tables.
2. `MISSING_DUE` — Type New order or Revision, and no `clientDueAt`.
3. `TIMEZONE_CLOSING` — matched Client IANA, weekday, local time in the last two hours of 09:00–17:00 (reuse `OPEN_END_MINUTES` in [time-zones.ts](../../../lib/clients/domain/time-zones.ts), so 15:00–17:00 local).
4. `HOUSE` — Client house account.

Unmapped timezone, weekend, or sleeping office: no timezone boost. Communication without a due: no missing-due boost.

Partition the clock-ranked list into breached vs not. **Never** move a non-breached ticket above a breached ticket. From the non-breached partition, promote up to **3** boost-eligible tickets to the front of that partition (signal rank, then clock).

Why line: template from the winning signal (`Unread inbound`, `Missing client due`, `Client office closing`, `House account`). Optional LLM polish when AI is healthy. If Ollama is degraded, templates only — Play still renders.

## Shift blockers

Show every applicable banner. **Primary CTA** is the first that applies:

1. **Present** — `clockAction === "present"`. Recommended card is Present (header profile chip; do not reuse the header’s “No shift to clock in” copy). Up next still lists live My Tickets. **Claim is disabled** until Present. Open on already-assigned tickets still works.
2. **Accept incoming handover** — `incomingHandovers > 0`. Primary CTA links to `/workspace/handover`. SOP-CS-04: accept before claiming new Unassigned. Up next still visible.
3. **Sign-off blocked** — banner + link to Handover. Does not replace Recommended while live My Tickets exist. If live count is 0 and a sent `PENDING` handover or assigned solved work remains, Recommended is the handover CTA.
4. Signed off / no shift: Play is read-only (open own tickets). Claim disabled. No idle Claim push.

## Next-best-action tree

Clocks rank tickets. The tree names the **step** on the recommended ticket or the page CTA. First match wins. The desk is not a composer and does not launch the SOP wizard.

Page-level kinds: `PRESENT`, `ACCEPT_HANDOVER`, `BLOCKED_SIGNOFF`, `CLAIM_UNASSIGNED`.

Per live ticket:

- `SEND_FIRST_RESPONSE` — no `firstRespondedAt` → SOP-CS-01
- `SET_CLIENT_DUE` — New order or Revision, no `clientDueAt` → SOP-CS-01
- `REVIEW_FILES` — New order or Revision with attachments or file links → SOP-CS-03
- `WARN_OR_CHASE` — clock remaining ≤ 1 hour → SOP-CS-02 (internal note / warn client; Send still on detail)
- `SEND_DELIVERY_REPLY` — Open, New order or Revision, first response done → SOP-CS-02
- `OPEN_TICKET` — fallback

**Open ticket** goes to `/workspace/tickets/[ticketId]`. Ticket detail opens **Client details** on the right rail by default; AI assist stays available from the icon strip. Human Send / Apply only. Nothing on this page sends Gmail.

Admin floor flags (advisory, not assignment):

- Overloaded — anyone on the floor with live New+Open ≥ 8
- Idle with queue — someone Online / Busy / On Break with 0 live, and unassigned Work > 0
- Missing coverage — nobody Online / Busy / On Break among floor people (Offline does not count as covering)

## Layout

**Executive stack**

1. Blocker banners
2. One Recommended card (ticket or page CTA)
3. Always-on Up next
4. Waiting-on-customer count → Views
5. Claim queue is always the right-hand rail (cap 12), including while live My Tickets is showing.

Recommended card: ticket number, client internal name (or customer email), Type, clock label, client local **Open / Sleeping** when IANA is mapped (omit when unmapped), NBA step + SOP code, boost why if any, **Open ticket** or **Claim**. Claim-first: number and subject are not links for executives on unclaimed rows. Own live cards also expose **Release** (single ticket). No bulk bar.

Quiet refresh copy: “Updated just now” / last-refresh time. No “Live queue” pulse.

**Admin**

1. Floor strip (full width) — Online / Busy / On Break / Idle / Absent / Offline tally, queue depth, hot-queue count (unassigned overdue or due ≤ 2 hours), today’s handover batch count, AI flags, compact who / load cards for **every active CS executive** (Offline when they have no live presence; Admins, `PENDING_ACTIVATION`, and `DISABLED` stay off), **Recent releases** (today `Asia/Dhaka`, newest 8; auto Sign off rows labeled **Auto sign-off**). Offline is floor-only (`DeskFloorPresence`); do not add it to shared `PresenceIndicator` (Messages / sidebar stay Online / Busy / On Break / Absent / Idle).
2. Below that, `xl` two columns: left is personal Play only if the Admin has live tickets; right is the always-on Claim rail (`32rem`; executive heading **Queue**, Admin copy **Queue peek**; may open rows; Claim available but not pushed). Assign-other stays on `/workspace/assignment` (sidebar). Rail layout follows [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md).

No desk search (header global search stays). No Everyone, mailbox, Work vs Noise, `layout=board`, or status tabs on this page.

## Query params

Keep `view=mine` (Play) and `view=unassigned` (Claim queue / Admin peek). Ignore leftover `mailbox`, `work`, `layout`, `status`. `/workspace/assigned-task` still redirects to `?view=mine`.

## Cut from this page

Grouped status tables, board layout entry (`support-desk-board.tsx` — stop linking; prune only after a prove-alive report), Portal facet, Open / Pending / Solved counters, attention chips that do not filter, updates feed as a primary rail, Work vs Noise, bulk bar.

Work vs Noise and bulk (status, priority, tag add/remove; **Claim** / **Release** Admin-only) stay on Views. Collision / presence stays on ticket detail.

## States

- **Loading:** skeleton of blockers + recommended + list so the stack does not jump ([workspace loading.tsx](../../../app/(protected)/workspace/[section]/loading.tsx)).
- **Empty live + empty queue + on shift:** “You’re clear” plus waiting-on-customer count when > 0.
- **Claim / Release pending:** disable the control; `aria-live` result.
- **AI / boost failure:** Play still ranks by clock; omit polished why.
- **Error:** domain message via `actionErrorMessage`; no screaming-case identifiers.

## Data

New pure domain:

- `lib/tickets/domain/desk-play.ts` — live predicate, clock remaining, rank, boost, cap 12
- `lib/tickets/domain/next-best-action.ts` — kinds above

Loader `loadDeskPlay` (in [dashboard.ts](../../../lib/tickets/server/dashboard.ts) or a sibling) in one `prisma.$transaction`. Do **not** pin `CLIENT_SUPPORT`. Fetch Claim client and portal lists separately so a tab cannot starve. Always load `claimItems`. Admin floor (`loadDeskPlayFloor`) lists every `accountStatus: ACTIVE` CS executive; presence is `listPresenceStatuses`, else floor-only `OFFLINE` on `DeskFloorPresence`. Admins, `PENDING_ACTIVATION`, and `DISABLED` stay off the floor. Shared `PresenceIndicator` is unchanged (no Offline). Admin floor adds `recentReleases`. Reuse `evaluateSla`, `getClockMenuState`, incoming handover count, read cursors, client timezone helpers. Refresh every **10s** (`desk-refresh` pattern). Claim / Release still call `takeTicket` / `releaseTicket` (executive Release requires a reason).

## Testing

- Unit: clock sort, never-bury boosts, signal rank, NBA first-match, Claim disabled until Present, idle → Claim queue
- Integration: mixed workstreams on Play, Claim Client/Portal totals, Claim-first (`assertTicketAccess` unchanged), Admin not pushed to Claim, `view=mine` deep link, Admin floor lists ACTIVE CS executives including Offline and excludes Admins, DISABLED, and PENDING_ACTIVATION
- E2E: executive stack; Present blocker; idle Claim; Admin floor; no grouped table; Queue Client / Portal tabs
- Rewrite [tests/integration/desk-dashboard.test.ts](../../../tests/integration/desk-dashboard.test.ts) and desk cases in [tests/e2e/workspace.spec.ts](../../../tests/e2e/workspace.spec.ts); locators that look for “Take” become “Claim”

## Out of scope

Order-desk hub, assign-from-floor, auto-send / auto-ack, Socket.io, LLM replacing clock sort, fetching Dropbox/Drive files, renaming `takeTicket` / `view=mine`, Zendesk Play-mode on ticket detail, Play skip-if-another-agent-is-viewing, list-row collision icons, J/K keyboard, Agent Home Auto assist queue, desk composer, SOP wizard on the desk, pruning `support-desk-board.tsx` until a prove-alive report.
