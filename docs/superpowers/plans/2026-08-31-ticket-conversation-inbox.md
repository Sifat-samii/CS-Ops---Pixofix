# Ticket Conversation Inbox Implementation Plan

> **For agentic workers:** Execute inline in this session. User asked to implement; do not wait for a second execution-choice prompt. Do not commit unless the user asks.

**Goal:** Inbox-style ticket thread (inbound left, outbound right, notes center), quote stripping, visible reply signature, Conversation CC.

**Architecture:** Domain helpers for visible body, Reply All CC, and signature text/HTML. Additive `TicketMessage.ccAddresses`. Gmail parse/send `Cc`. Composer and `ticket-thread.tsx` consume those helpers. Stored `textBody` is unchanged except new sends persist message + generated signature.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, existing Gmail adapter, Vitest, Playwright.

## Global Constraints

- Human-only: signature and CC go out only on **Send reply**.
- Do not rewrite stored historical `textBody`.
- Do not render inbound HTML. No DOMPurify. No BCC.
- In-app chrome stays TUUO; customer signature stays Pixofix links.
- Authorization unchanged.

## Files

- Create: `lib/tickets/domain/email-body.ts`, `lib/tickets/domain/reply-signature.ts`, `lib/tickets/domain/conversation-cc.ts`
- Create: `tests/unit/email-body.test.ts`, `tests/unit/reply-signature.test.ts`, `tests/unit/conversation-cc.test.ts`
- Create: `app/components/ticket-reply-signature.tsx`
- Create: `prisma/migrations/20260831140000_ticket_message_cc/migration.sql`
- Modify: `prisma/schema.prisma`, `lib/gmail/types.ts`, `lib/gmail/parse-message.ts`, `lib/gmail/real.ts`, `lib/gmail/fake.ts`, `lib/gmail/sync.ts`
- Modify: `lib/tickets/server/ticket-service.ts`, `lib/tickets/server/send-ticket-reply.ts`, `app/(protected)/tickets/actions.ts`
- Modify: `app/components/ticket-thread.tsx`, `app/components/ticket-forms.tsx`, `app/components/ticket-detail-workspace.tsx`, `app/(protected)/workspace/tickets/[ticketId]/page.tsx`
- Modify: unit/integration/e2e tests as needed
- Docs: spec already written; update AGENTS route note when shipped

## Tasks

1. Domain: quote strip, signature, CC (unit TDD)
2. Gmail parse/send Cc + schema `ccAddresses`
3. Persist ingest/reply; append signature on send (integration)
4. Thread UI inbox + composer signature/CC
5. E2E + AGENTS shipped notes

No git commits in this plan.
