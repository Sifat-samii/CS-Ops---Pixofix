# TUUO CS Ops Ticket Email Attachments Design

Date: 2026-09-03  
Last updated: 2026-09-04  
Status: Approved, shipped  

Related: [2026-08-31-ticket-conversation-inbox-design.md](./2026-08-31-ticket-conversation-inbox-design.md), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

Where this file disagrees with the conversation-inbox spec on **email attachments in the thread and the Attachments rail**, this file wins. Composer To, CC, quote stripping, signatures, and human-only outbound stay as in that spec.

## Goal

On `/workspace/tickets/[ticketId]`, agents can preview PNG/JPEG and download clean ticket files from the conversation bubble and the right-rail Attachments cabinet, through an authenticated byte stream. Reply **To** stays the requester; extra people go on **CC**.

## Product rules

- **To** is `Ticket.customerEmail`, read-only. Extra recipients are Conversation CC only. No Change requester, no Forward, no editable To.
- **Primary:** chips on that message in the thread (inbound, outbound, and internal notes that already have `messageId` files).
- **Secondary:** the right-rail Attachments app stays as the ticket-wide cabinet.
- **PNG/JPEG:** thumbnail + lightbox + Download (same visual as Internal Messages).
- **PDF, text, zip, and every other allowed type:** download only.
- **Unscanned / infected / failed:** filename stays visible; download and preview are blocked.
- Legacy files with `messageId = null` appear in the rail only. No backfill.

## Download

`GET /api/tickets/attachments/[attachmentId]`

- Signed-in user only (`requireUser`).
- View access matches ticket detail: Admin, assignee, or follower (`getTicketForUser`).
- File must be `CLEAN`.
- App reads bytes from the object store (local files or MinIO) and streams them. The browser never receives a MinIO signed URL or `https://files.local/…`.
- `?download=1` or a non-preview MIME → `Content-Disposition: attachment`.
- PNG/JPEG without that flag → `inline` for thumbnail/lightbox.
- Headers: `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.

`requestAttachmentDownloadAction` / `AttachmentDownloadForm` are removed.

## Ingest

When Gmail ingest creates a `TicketMessage` (inbound or mailbox-authored), persist each part with that message’s `id` on `Attachment.messageId`. Failed scans still create a row, also with `messageId`. Send reply and internal-note attach already pass `messageId`.

## Loading, empty, error

- No files: thread has no chip row; rail keeps “No email attachments or file links on this ticket.”
- Image preview: brief loading; if fetch fails, the chip stays and Download still works.
- Blocked scan: chip/row visible, not a link; “Download blocked until the file is clean.”
- Denied or missing: 403/500 JSON; no layout jump.

## Authorization

Unchanged. Do not weaken `getTicketForUser`. Unclean files never stream.

## Out of scope

Editable To, Change requester, Forward, BCC, PDF iframe, Word/Excel MIME or preview, zip listing, CID images in inbound HTML, backfilling old `messageId = null` rows, changing Internal Messages download.

## Testing

- Unit: `ticketAttachmentUrl`; workspace maps per-message attachments; thread source includes `TicketAttachmentChip`; composer has no `name="to"`.
- Integration: `loadTicketAttachment` for assignee, follower, Admin; other executive denied; INFECTED denied; Gmail sync writes `messageId` on inbound and mailbox-authored files.
- E2E: Invoice copy thread shows a clean `invoice.png`; Attachments rail blocks infected `payload.pdf`; clean download href is `/api/tickets/attachments/`; To stays the customer email.
