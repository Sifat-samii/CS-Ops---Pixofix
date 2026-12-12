# TUUO CS Ops portal mail on Support Desk and Ticket Views

Date: 2026-09-02  
Last updated: 2026-11-02  
Status: Paused

**Pause (2026-11-02):** Ticket management is client-support mail only until a separate order-desk flow exists. Portal ingest is off (`mailboxIngestEnabled`). Support Desk, Assignment Queue, and Ticket Views pin `CLIENT_SUPPORT`. Client / Portal switches and the Admin **Client mail** / **Portal mail** views are removed (`client-mail` and `portal-mail` stay in `RETIRED_TICKET_VIEW_SLUGS`). Existing `ORDER_DESK` rows are hidden, not deleted. The historical contract below is kept for the later resume.

Related: [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md), [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md), [2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

This file is **authoritative** for showing `ORDER_DESK` (portal) tickets on Support Desk Shift Play and Ticket Management, the Support Desk Queue Client / Portal switch, and the Admin **Client mail** / **Portal mail** system views. Auto-assign (`drainQueue`) stays `CLIENT_SUPPORT` only. Assignment Queue chrome is unchanged.

## Goal

Operators can see and work portal mail in the same workspace as client mail. Support Desk Queue switches Client / Portal the same way Assignment does. Ticket Views list both streams by default. Admin gets two extra views that split the streams. Executives do not get those views; assigned portal tickets still appear in **My open**.

## Support Desk

`loadDeskPlay` does **not** pin `CLIENT_SUPPORT`. **My Tickets**, waiting counts, Claim fetch, Admin floor people load, and hot-queue count include both workstreams.

The right-hand **Queue** (executive) / **Queue peek** (Admin) uses Assignment’s Client / Portal segmented switch (`queuedTicketsForMailbox`, `queueMailboxEmptyCopy`, `ASSIGNMENT_QUEUE_MAILBOX_TABS`). Combined count stays on the heading. Each segment shows its count. Default **Client**. React state only (resets on reload). Visible list is ranked unassigned live tickets for that tab, cap 12 (`PLAY_LIST_CAP`). Empty copy: **No client mail waiting.** / **No portal mail waiting.** Claim-first, Claim, and Admin open-from-peek stay as today.

`DeskPlayRow` includes `mailboxAddress` so the rail can reuse `queuedTicketsForMailbox`. Server also returns `claimClientTotal` and `claimPortalTotal` (unassigned live counts by workstream) so tab badges stay accurate when the fetch cap truncates.

## Ticket Views

`TicketViewConditions.workstream` is optional (`CLIENT_SUPPORT` | `ORDER_DESK`). Omit = both streams. `conditionsToFilter` / `listTicketsForView` must not force `CLIENT_SUPPORT`. Manage custom-view forms do **not** expose a workstream field; mailbox checkboxes already exist.

Existing system views omit `workstream` (both streams). **New Clients** “first work ticket” (`listFirstWorkTicketIdsSince`) counts either stream.

Admin Ticket Views order:

1. All open  
2. Unassigned  
3. **Client mail** (`client-mail`) — live work, team-wide, `CLIENT_SUPPORT`  
4. **Portal mail** (`portal-mail`) — live work, team-wide, `ORDER_DESK`  
5. New Clients  
6. Resolved  
7. Released  
8. My open  
9. My pending customer  
10. My Resolved  
11. Custom views  

Then **Noise** / **Noise emails** (both mailboxes, unchanged).

Both new views are `adminOnly`, `railGroup: TICKET`, live statuses, `assignmentScope: ALL`, `work: WORK_ONLY`. Executives opening `?v=client-mail` or `?v=portal-mail` get the same inaccessible / canonicalize-away treatment as other Admin-only slugs. Executive rail order is unchanged.

## Auto-assign

Unchanged: `drainQueue` still drains `CLIENT_SUPPORT` only. Portal stays in Assignment Queue and the Support Desk Portal tab for Claim or Admin dispatch.

## Out of scope

Order-desk hub page, Client / Portal tabs on My Tickets or Admin floor, mixed auto-assign, a workstream field on Manage, Noise split by mailbox, Assignment chrome changes.

## Testing

- Unit: optional `workstream` on conditions; omit means no pin; Admin rail order; reserved slugs `client-mail` / `portal-mail`.  
- Integration: All open includes portal; Client mail / Portal mail split; executives cannot resolve those slugs; `loadDeskPlay` Claim includes portal rows with `mailboxAddress`.  
- E2E: Admin All open can show portal seed; Portal mail view lists it; Client mail does not.
