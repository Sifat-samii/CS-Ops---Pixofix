# Human-only client email policy

Date: 2026-08-23  
Last updated: 2026-08-29  
Status: Approved, shipped Phase 1

## Rule

Outbound email to a customer (`customerEmail`) may **only** be sent when:

1. A signed-in `ADMIN` or `CS_EXECUTIVE` invokes `replyToTicketAction`.
2. The executive clicks **Send reply** after reviewing the draft.

## Allowed (not outbound to client)

- AI `suggestedReply` shown on ticket detail; **Insert into draft** only.
- Reply template chips that copy text into the reply draft.
- Internal notes (`INTERNAL` direction) — never Gmail.
- In-app notifications to staff.
- Desk bulk editing (`bulkTicketAction`): status, priority, Take, Release and Admin assign are internal state only. Bulk-resolving a ticket does not notify the customer.

## Forbidden

- Auto-acknowledgment on new ticket.
- Worker, ingest, AI job, SLA job, or cron calling `GmailAdapter.sendReply`.
- Any automated path that sends to `customerEmail` without explicit human Send.

## Enforcement

- `lib/tickets/domain/outbound-policy.ts` — `assertHumanInitiatedClientReply` in `replyToTicketAction`.
- `tests/integration/human-only-outbound.test.ts` — ingest + AI job produce no outbound messages.
- Code review: `sendReply` imports limited to ticket actions and Gmail adapter tests.

## First response UX (no auto-send)

For tickets without `firstRespondedAt`, the detail page shows a **First response** panel with the AI suggested reply and one-click insert into the draft. Sending still requires **Send reply**.
