# Ticket Email Attachments Implementation Plan

> **For agentic workers:** Execute inline in this session. User asked to implement; do not wait for a second execution-choice prompt. Do not commit unless the user asks.

**Goal:** Agents can preview PNG/JPEG and download clean ticket files from the conversation bubble and the right-rail Attachments cabinet, via an authenticated byte stream (not a fake signed URL).

**Architecture:** Reuse the Internal Messages pattern. `loadTicketAttachment` authorizes with `getTicketForUser` (Admin, assignee, or follower) and streams `CLEAN` bytes from the object store. Gmail ingest writes `Attachment.messageId` so chips sit on the right email. The composer To field does not change.

**Tech Stack:** Next.js App Router, Prisma, existing object store / ClamAV pipeline, Vitest, Playwright.

## Global Constraints

- To stays `Ticket.customerEmail` (read-only). Extra people go on CC only. No Change requester, no Forward, no editable To.
- PNG/JPEG: thumbnail + lightbox + Download. PDF, text, zip, and everything else: download only.
- Do not add Word/Excel MIME types. Do not add PDF/Office/zip in-app viewers.
- Never give the browser a MinIO or `https://files.local/` signed URL. Stream bytes through the app.
- Download only when `scanStatus === "CLEAN"`. Unclean files stay visible and blocked.
- Authorization unchanged: do not weaken `getTicketForUser` / follower scope.
- Human-only outbound unchanged. Do not render inbound HTML.
- No git commits unless the user asks.

## Locked product rules (from brainstorm)

- Reply To is the requester. CC is enough for extra recipients.
- Primary UX: chips on that message in the thread. Secondary: right-rail Attachments list (keep it).
- Internal notes that already have `messageId` files also show chips (same rule: files on the message that owns them).
- Legacy files with `messageId = null` appear in the rail only. No backfill.

## Data flow

```mermaid
flowchart LR
  gmail[Gmail ingest] --> att[Attachment with messageId]
  send[Send reply] --> att
  att --> detail[Ticket detail workspace]
  detail --> thread[Thread chips]
  detail --> rail[Right-rail cabinet]
  thread --> api["GET /api/tickets/attachments/id"]
  rail --> api
  api --> store[Object store get]
```

## File map

- Create: `docs/superpowers/specs/2026-09-03-ticket-email-attachments-design.md`
- Create: `docs/superpowers/plans/2026-09-03-ticket-email-attachments.md`
- Create: `lib/tickets/domain/attachments.ts`
- Create: `app/api/tickets/attachments/[attachmentId]/route.ts`
- Create: `app/components/ticket-attachment-chip.tsx`
- Create: `tests/unit/ticket-attachments.test.ts`
- Modify: `lib/attachments/pipeline.ts` — add `loadTicketAttachment`; change `signedDownloadUrl` to return the app URL
- Modify: `lib/gmail/sync.ts` — persist attachments with `messageId` for inbound and mailbox-authored mail
- Modify: `lib/tickets/server/ticket-service.ts` — include `messages.attachments` on `ticketDetailInclude`
- Modify: `lib/tickets/server/ticket-detail.ts` — per-message attachments; rail keeps ticket-level list with mime/size
- Modify: `app/components/ticket-thread.tsx`, `ticket-detail-workspace.tsx`, `ticket-attachments-panel.tsx`
- Modify: `app/components/messages-attachment-chip.tsx` — optional `viewUrl` / `downloadUrl`
- Modify: `app/(protected)/tickets/actions.ts` — delete `requestAttachmentDownloadAction`
- Delete: `app/components/attachment-download.tsx` after the panel no longer imports it
- Tests: `tests/integration/attachments.test.ts`, `tests/integration/attachment-scan.test.ts`, `tests/integration/gmail-sync.test.ts`, `tests/unit/ticket-detail.test.ts`, `tests/e2e/workspace.spec.ts`, `tests/e2e/test-server.ts`
- Docs: `AGENTS.md`; `docs/superpowers/specs/2026-08-31-ticket-conversation-inbox-design.md`

`proxy.ts` does not match `/api/*`. The new route uses `requireUser`. Do not add it to the page-route table.

## Tasks

1. Spec + this plan (docs)
2. Domain URL + `loadTicketAttachment` (TDD) + GET route
3. Gmail ingest writes `messageId`
4. Detail workspace payload
5. Thread chips + rail download
6. E2E + AGENTS
7. `pnpm release:check` + codebase alignment audit

No git commits in this plan.
