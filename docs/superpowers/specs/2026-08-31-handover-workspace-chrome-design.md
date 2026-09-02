# TUUO CS Ops Handover Workspace Chrome Design

Date: 2026-08-31
Last updated: 2026-09-02
Status: Implemented

Related: [2026-08-23-shift-ticket-handover-design.md](./2026-08-23-shift-ticket-handover-design.md) (create / accept / decline / cancel, recipients, sign-off block — still authoritative for domain; auto Sign off is [shift-boundary attendance](./2026-09-02-shift-boundary-attendance-design.md)), [2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md) and [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md) (visual family). This file is authoritative for `/workspace/handover` chrome.

## Goal

Make Handover look and flow like Assignment and Ticket Views: a flush, viewport-capped shift-change workspace with compact type, independently scrolling panes, and a sticky footer for Send / Accept / Decline / Cancel — not a padded stack of `ui-panel` cards. Domain stays as in the 2026-08-23 spec: tickets remain with the sender until Accept; **manual** sign-off stays blocked by open work or a sent `PENDING` batch; auto Sign off skips that block ([shift-boundary attendance](./2026-09-02-shift-boundary-attendance-design.md)); no Gmail.

## Layout

TUUO sidebar and header stay. Handover keeps the normal header (kicker Workspace / title Handover, header border). It does **not** use session tabs or the ticket-detail header. `AppShell` drops main padding on this path (`isHandoverPath`) the same way it does for Views and Assignment.

The workspace is full-bleed under the header: `h-[calc(100dvh-var(--header))]`, `overflow-hidden`, `border-b border-border bg-surface`, the same outer shadow as `TicketWorkspaceShell`. Column: `flex min-h-0 flex-col` with toolbar / `flex-1 min-h-0` board / footer. The window never grows.

- **Toolbar:** One `h-11` strip matching Assignment shift tabs. Executives get **Outgoing** / **Incoming (n)** underline tabs (`border-b-2`, selected `border-accent`). No in-workspace **Handover** heading — the TUUO header already shows Workspace / Handover. Count (`{n} open` / `{n} waiting` / `{n} today`) sits on the right with SOP-CS-04 (Admin also **Open Assignment**).
- **Board:** Executives switch compose+sent vs incoming list+detail. Admin is a full-width table of today’s batches. Panes are rail columns (`border-r`, independent scroll), not `ui-panel` cards.
- **Footer:** Always a strip (`border-t`, `bg-background/35`) so the board does not jump. Idle/status copy on the left; Send / Accept / Decline / Cancel in the strip. Errors and success live in the strip (`aria-live`).

Loading uses a flush skeleton (`app/(protected)/workspace/handover/loading.tsx`). Empty stays in the board. The route `error.tsx` is a standalone dashed alert (same pattern as ticket detail).

## Toolbar chips

Executives only. Client-side `role="tablist"` tabs **Outgoing** | **Incoming (n)** — data is already loaded; there is no GET `tab` query. Selected tab uses Assignment underline chrome (`border-b-2 border-accent`, `text-[13px]`). Inactive tabs are muted with a transparent bottom border. Nav label: Handover.

Default tab: **Incoming** when any `PENDING` batch is addressed to the actor; otherwise **Outgoing**. That is the start-of-shift path.

Count on the right of the strip: outgoing `{n} open` (eligible tickets), incoming `{n} waiting`, admin `{n} today`.

SOP-CS-04 is a compact toolbar link to `/sop`. Admin also has **Open Assignment**.

## Footer

- **Outgoing:** **Send for acknowledgment** disabled until tickets + recipient + at least one summary field (same as today). Idle copy: Select tickets and add a summary. Ready copy: `{n} tickets → {name}`.
- **Incoming:** **Accept handover** plus reason field plus **Decline** grouped together. Disabled until a batch is selected. Decline still requires reason.
- **Admin:** **Cancel stuck handover** when a `PENDING` row is selected; otherwise muted Select a pending batch.

## Outgoing — compose | sent `22.5rem`

Left pane scrolls: dense ticket list, then one recipient row, then notes. Phone stacks compose first (`max-xl:min-h-[28rem]`), sent under it (`max-xl:max-h-48`).

- **Tickets:** Header Select all + `{n} selected`. Each row is one line: checkbox, `#S-1` / `#D-6` (`ticketNumberLabel` + `TicketOpenLink`), truncated subject, solid `TicketChromeBadge` + `statusBadgeTone`, outlined rounded-full priority (`priorityBadgeTone` + `priorityLabel` — same visual as Views, inlined here). Client due is muted trailing text only when set. Default all selected. No per-ticket cards.
- **Recipient:** One row labeled **Employee**. Native `select` (`name="toUserId"`) lists every active CS executive except the sender; option text is name · employee id · shift name when rostered (and Present when clocked in). Unrostered people omit the shift name and the selected-row badge. `PresenceAvatar` + selected `TicketChromeBadge` shift tag (`shiftBadgeTone`) + `PresenceLabel` once. No duplicate name chip under the select. Empty: No other executives to hand over to.
- **Notes:** Four fields (`completed`, `needsAction`, `atRisk`, `commitments`) concatenated by `structuredSummary`. Compact 2-col grid, labels `text-[11px]`, textareas `min-h-12`, `resize-y`. Placeholder Add concise context.

**Sent rail:** Compact rows — To {name}, time (`Asia/Dhaka`), status pill, `{n} tickets`. Do not list tickets until the row is selected. Selected fill matches Views. Default-select the latest `PENDING` so Cancel is one footer click. Expanded: `#number` links only. Decline reason as a danger note when present. Cancel stays `cancelHandoverAction` for `PENDING` only.

## Incoming — list `18rem` | detail

List: From {name}, `{shift} · {date}`, `{n} tickets`, status pill. `aria-selected` + Views fill. Default-select the first pending batch.

Detail: compact summary (split existing `summary` on blank lines into labeled blocks — display only), then the same dense ticket rows (links + chrome badges). Empty: No handovers are waiting.

Accept / Decline only in the footer, bound to the selected batch.

## Admin — full-width table

Columns: From → To, shift · work date, ticket count, status, sent time. Rows start collapsed. Default-select the first `PENDING` row (or the first row) so **Cancel stuck handover** is available without expanding. Click a row to select it and expand or collapse a full-width ticket dropdown (number, subject, status, priority via `TicketChromeRow`). Clicking the open row again collapses it; footer cancel still follows the selected `PENDING` row. Empty: No handovers today. When today’s `AUTO_SIGN_OFF` releases exist, a strip above the table (`aria-label="Auto-signed off tickets"`) lists **Returned after auto sign-off** (ticket number, person, Asia/Dhaka time).

## Testing

- Unit: `tests/unit/page-title.test.ts` (`isHandoverPath`), `tests/unit/workspace-shell-layout.test.ts` (flush shell, chips, footer, Admin expand/collapse `aria-expanded` / Show-Hide tickets / `colSpan={5}`, `TicketOpenLink` / chrome badges, no `ui-panel` compose cards)
- E2E: `tests/e2e/handover.spec.ts` (heading **Handover**, Still needs action, Send for acknowledgment, Incoming waiting batch, Accept handover, sign-off block/unblock)

## Out of scope

Prisma, handover service contracts, recipient rules, notifications, GET `tab` query, Support Desk / Assignment restyle, collapsing the four summary fields, session tabs on Handover.
