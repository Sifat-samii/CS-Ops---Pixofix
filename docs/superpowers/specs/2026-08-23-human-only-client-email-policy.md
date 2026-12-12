# Human-only client email policy

Date: 2026-08-23  
Last updated: 2026-11-02  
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

## Testing kill switch

Master env `OUTBOUND_EMAIL_ENABLED` (`lib/gmail/outbound-gate.ts`). Default **off**. Only the exact value `true` enables Gmail. While off:

- **Send reply** still records the thread (`TicketMessage.delivery=HELD`, placeholder `gmailMessageId`) so operators can test the workspace.
- The composer label is **Save reply (not sent)**.
- `GmailAdapter.sendReply` is never called. The Real adapter also refuses unless the switch is on.
- Workers, ingest, AI, SLA, handover, SOP, and health checks still never send.

Turn it on only when live outbound is intended. `.env.example` ships `OUTBOUND_EMAIL_ENABLED=false`. `/api/health` reports `outboundEmail` as `enabled` or `disabled`.

## Enforcement

- `lib/gmail/outbound-gate.ts` — `isOutboundEmailEnabled` / `assertOutboundEmailEnabled` before every Gmail send.
- `lib/tickets/server/send-ticket-reply.ts` — holds the reply when the switch is off.
- `lib/tickets/domain/outbound-policy.ts` — `assertHumanInitiatedClientReply` in `replyToTicketAction`.
- `tests/unit/outbound-gate.test.ts`, `tests/integration/human-only-outbound.test.ts` — ingest + AI job produce no outbound messages; held replies skip Gmail.
- Code review: `sendReply` imports limited to ticket actions, the outbound gate, and Gmail adapter tests.

## First response UX (no auto-send)

For tickets without `firstRespondedAt`, the detail page shows a **First response** panel with the AI suggested reply and one-click insert into the draft. Sending still requires **Send reply**.
