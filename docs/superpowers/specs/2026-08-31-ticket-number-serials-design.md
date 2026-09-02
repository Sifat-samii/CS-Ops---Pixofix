# TUUO CS Ops Ticket Number Serials Design

Date: 2026-08-31  
Last updated: 2026-09-02  
Status: Approved, shipped  

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md), [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md), [2026-08-31-zendesk-ticket-tabs-design.md](./2026-08-31-zendesk-ticket-tabs-design.md), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md), [2026-09-02-database-integrity-indexes-design.md](./2026-09-02-database-integrity-indexes-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

This file is authoritative for **`Ticket.number` allocation** and mailbox **workstream** writes. Lists and search still display the stored `Ticket.number` only. Session tabs show `#` plus that number on line 2 (client then status is line 1; see the tabs spec). The conversation header shows **Ticket ID** and **Thread ID** (`gmailThreadId`) on one truncated row so the header does not grow.

## Goal

Issue a short, speakable ticket number per mailbox stream. Support mail and cs.datadesh / portal mail each have their own counter, their own Postgres sequence, and their own `Ticket.workstream` so the two email streams stay separate in the database and in Support Desk / Ticket Views.

## Format

| Mailbox purpose (`mailboxPurpose`) | Prefix | Workstream | Examples |
|---|---|---|---|
| `CLIENT` (`support@` and any non-portal address) | `S-` | `CLIENT_SUPPORT` | `S-1`, `S-42`, `S-1842` |
| `PORTAL` (`cs.datadesh@gmail.com`, `orderdatadesh@gmail.com`, `orderdata@pixofix.test`) | `D-` | `ORDER_DESK` | `D-1`, `D-42`, `D-1842` |

No zero padding. `S-1` and `D-1` may both exist (`Ticket.number` stays globally unique). Session tabs already show `#` plus the stored number (`#S-42`). Support Desk and Ticket Views list both streams. Admin Ticket Views split them as **Client mail** / **Portal mail**. Assignment Queue and Support Desk Claim filter display with Client / Portal. Auto-assign (`drainQueue`) drains `CLIENT_SUPPORT` only.

## Allocation

- New tickets (inbound ingest and follow-up create) call `nextval` on `ticket_number_support_seq` or `ticket_number_datadesh_seq`, then `formatTicketNumber(sequence, purpose)` in `lib/tickets/domain/ticket-number.ts`.
- Purpose comes from the **mailbox the mail landed in**. Ingest and follow-up also set `Ticket.workstream` via `workstreamForMailbox` (`CLIENT_SUPPORT` vs `ORDER_DESK`).
- Follow-ups take the **next** number on the **same** mailbox serial.
- The leftover `ticket_number_seq` is dropped in `20260902040000_database_integrity_and_indexes`. New tickets use only `ticket_number_support_seq` and `ticket_number_datadesh_seq`.

## Existing tickets

Migration `20260831190000_backfill_ticket_mailbox_serials` rewrites every stored `Ticket.number` (including leftover `PXC-…`) onto `S-n` / `D-n` in `createdAt` order per mailbox purpose, sets workstream from that mailbox, and restarts both sequences after the last issued number. `lib/tickets/server/ticket-number-backfill.ts` is the tested equivalent. Notifications, audit details, and Gmail subjects that already printed `PXC-…` stay. Threading is still `(mailboxId, gmailThreadId)`.

## Tests

- Unit: `formatTicketNumber` and `planMailboxTicketSerials`; `workstreamForMailbox`.
- Integration: sequential support numbers; independent S and D serials and workstreams; portal ingest is `D-` + `ORDER_DESK`; leftover `PXC-` rows rewrite to `S-` / `D-` and the next ingest continues the counter.
- E2E: session tab accessible name includes `#S-` for ingest-created support tickets; conversation header shows Ticket ID, Thread ID, and Via on one row.

## Out of scope

Building the order-desk UI hub, parsing ticket numbers out of Gmail subjects.
