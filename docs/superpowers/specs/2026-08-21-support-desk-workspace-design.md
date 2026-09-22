# TUUO CS Ops Support Desk Workspace Design

Date: 2026-08-21  
Last updated: 2026-09-08  
Status: Approved, largely shipped

The page contract for `/workspace/support-desk` is [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (implemented), except the always-on Claim rail and executive Release reason, which follow [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md), and the Claim Client / Portal switch plus mixed workstreams, which follow [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). The 08-26 grouped dashboard is shipped history. This file remains authoritative for mailboxes and ticket identity. Ingest reliability (fail-open, catch-up, Admin stale notify) is [2026-09-08-always-on-gmail-ingest-design.md](./2026-09-08-always-on-gmail-ingest-design.md). Ticket Management Views data is specified in [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md); layout is specified in [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md). Ticket detail layout, Closed-is-final ingest, and follow-up tickets are specified in [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md); that spec wins for `/workspace/tickets/[ticketId]` and for Closed customer-reply behavior.

Related: [2026-08-17-clients-module-design.md](./2026-08-17-clients-module-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md), [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (page contract; implemented), [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md) (Claim rail and executive Release), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (Claim Client / Portal switch; mixed workstreams). Product language: [CONTEXT.md](../../../CONTEXT.md). Inbox evidence: `support@pixofix.com` audit (file-delivery links, Frame.io / monday.com, client due dates, shared-address replies). That audit is domain evidence only; it does not replace this app’s stack.

## Implementation status (2026-08-22)

Shipped: Support Desk as the email inbox (mailbox facets, Work vs Noise, Admin All/Unassigned/Mine, executive Mine). Assignment and Ticket Management are live pages (see assignment-availability spec). Dual-mailbox classify/extract, noise auto-close, mailbox-authored outbound ingest, paged lists, ticket detail notes/templates/assets/triage, advisory AI uses recent thread text and skips noise, optional `clientId` match with Client internal name on detail, presence banners (20s freshness, not a lock), Insert into draft / Regenerate, ticket-detail 5s poll. Dual Gmail OAuth/`users.watch`/`renewWatch` when env tokens are set.

Not shipped: fetching Dropbox/Drive files. Unrelated leave UI is not part of this slice. Dual-mailbox Gmail OAuth/watch is implemented: `getGmailAdapter` returns `RealGmailAdapter` when refresh tokens are set; otherwise `FakeGmailAdapter`. See [2026-08-22-dual-gmail-oauth-design.md](./2026-08-22-dual-gmail-oauth-design.md).

## Goal

Support Desk is the **only email workspace**. Every Gmail thread on either CS mailbox is a **ticket**. At most one **non-Closed** ticket exists per thread; a Closed ticket plus follow-ups may share the thread (see the ticket-detail spec). Executives work mail as tickets: triage, assign, reply from that mailbox, internal notes, SLA, client due dates, and extracted file links. Upload/Download stays a separate local file tool, not email.

## Roles and access

- Both `ADMIN` and `CS_EXECUTIVE` load `/workspace/support-desk` and `/workspace/tickets/[ticketId]` for tickets they may access.
- `ADMIN` assigns on Assignment (Queue → Present: Online / Busy / On Break). Manual `assignTicket` / `assignTicketAction` still `requireRole(["ADMIN"])`. Online executives on a running assigned shift, or with overtime running for that shift, receive queued **client-support** Work via least-loaded auto-assign until they hold 10 assigned work tickets (not round-robin; Idle leftovers stay out of the pool; Claim and Admin assign ignore the cap and the shift-running check; portal tickets stay in Assignment Queue). Support Desk Unassigned is a peek; no inline assign.
- Both roles may **Claim** a queued ticket for themselves (`takeTicket`, assignment source `SELF`). An Admin can therefore hold and work a ticket. Assigning *another* person is still Admin-only, and auto-assign never targets an Admin. The running Support Desk page is Shift Play ([2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md)); the 08-26 grouped dashboard is shipped history.
- `CS_EXECUTIVE` opens only tickets assigned to them (`assertTicketAccess` is unchanged and still gates ticket detail, reply, notes, triage, status and priority). Executives may also run `view=unassigned` as a Claim-first queue peek so they can **Claim** work; number and subject are not links. `buildTicketListWhere` narrows every other executive list to `assignment.assigneeId = actor.id`. Hiding a peek is not authorization — the detail guard is.
- Executives hitting `/workspace/assignment` still redirect to `/workspace/support-desk?notice=forbidden`.
- Admins hitting `/workspace/assigned-task` still forbidden.

## Mailboxes

Two production mailboxes, both `EmailMailbox` rows. UI labels (do not rename npm/DB leftovers):

- **Client mail** — `support@pixofix.com`: client communication and **external** order intake (Dropbox, Drive, Canto, WeTransfer, Filecamp, and similar share links).
- **Portal mail** — `orderdatadesh@gmail.com`: Pixofix portal orders and internal mail about those orders.

Tests keep `support@pixofix.test` and add a second address such as `orderdata@pixofix.test`. Replies send only as `ticket.mailbox.address`. Never cross-send Client mail from the portal mailbox or the reverse.

## Ticket identity

At most one **non-Closed** ticket per Gmail thread `(mailboxId, gmailThreadId)`. Follow-up tickets after Closed reuse that thread and link via `followUpOfId`. See [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md).

- Same-thread replies stay on the **current non-Closed** ticket. An actionable reply on Closed creates a follow-up instead of reopening Closed.
- A **new** Gmail thread with the same project ref is a **new** ticket. Desk/detail show **Related tickets** by `projectReference`. Never auto-merge two different Gmail threads (wrong `sendReply` threadId).
- There is no Order entity. Order-ness is `category` + `intakeChannel` on the ticket.

## Daily process

1. Mail arrives on one mailbox. Ingest is idempotent per mailbox (`EmailEvent`, ticket uniqueness, message uniqueness).
2. If `From` equals the mailbox address: persist `OUTBOUND` on the existing thread. Do not set `customerEmail` to the mailbox. If no ticket exists yet, do not create a customer ticket from a sent-only stub.
3. Otherwise classify, extract assets/ref/due, persist the inbound message.
4. Noise (`actionable=false`) auto-`CLOSED` with reason `Auto-closed: not actionable`. Open counts exclude it.
5. Online executives on a running assigned shift, or with overtime running for that shift, receive queued **client-support** Work automatically until they hold 10 assigned work tickets. Idle leftovers stay out of the pool. Portal tickets stay in Assignment Queue for Admin dispatch. Admin assigns remaining Queue tickets on Assignment onto Present executives (Online, Busy, or On Break). Support Desk Unassigned is a peek. Executive works **Mine**: send reply, add internal note, edit triage, change status.
6. Solved (`RESOLVED`) + **actionable** customer reply reopens to `OPEN`. Closed + actionable customer reply creates a **follow-up ticket** (Closed stays Closed). Noise follow-ups do not reopen and do not create a follow-up.

**Share/delivery mail from a client or potential client is work.** Platform notification senders (monday.com, Frame.io, Microsoft, Dropbox noreply, Airtable, ClickUp, Adobe, WeTransfer, Canto, Filecamp, Slack, and similar) that do **not** match a registered client POC/CC contact are **Noise** (`actionable=false`, auto-Closed). Frame.io comments and monday.com item/assignment mail from those platforms are Noise unless the From address is a registered contact. Only OOO, bounces, empty receipts / “viewed your file” / marketing-noreply-with-no-payload, and unmatched platform senders are noise.

## Data model (additive)

Do not change `TicketStatus` meanings except Closed-is-final (no Closed → Open) as specified in [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md). Do not change `assertTicketAccess` or [`DEFAULT_SLA_POLICIES`](../../../lib/tickets/domain/priority.ts) minutes (MEDIUM first response stays 4 hours). A 30-minute org first-response target is a later `SlaPolicy` change.

### Ticket fields

- `category`: `NEW_ORDER` | `REVISION` | `APPROVAL` | `FEEDBACK` | `COMMUNICATION` | `SYSTEM_NOTIFICATION` | `OOO_BOUNCE` (default `COMMUNICATION`)
- `intakeChannel`: `EMAIL` | `PORTAL` | `EXTERNAL_LINK` (default `EMAIL`)
- `actionable` Boolean default `true`
- `projectReference` String? — normalized token (`30554`, `25033`)
- `clientDueAt` DateTime? UTC
- `clientDueLabel` String? — raw text when TZ/time cannot be parsed
- `clientId` String? optional FK to `Client` (match POC/CC `ClientContact.email` to `customerEmail`; INTERNAL staff CCs do not match; tickets remain valid without it)

Indexes: `mailboxId`, `category`, `actionable`, `projectReference`, `status`.

### TicketFileLink

`ticketId`, `url`, `host`, `provider`: `DROPBOX` | `DRIVE` | `WETRANSFER` | `CANTO` | `FILECAMP` | `FRAME_IO` | `OTHER`. Store the URL; do not log query secrets; do not fetch remote files into MinIO in this spec.

### TicketMessageDirection

Add `INTERNAL` (never Gmail). Ingest may write `OUTBOUND` when From is the mailbox, not only platform `recordAgentReply`.

### ReplyTemplate

`title`, `body`, optional `mailboxId`, `sortOrder`. Null `mailboxId` means both mailboxes. Seed v1 (exact copy):

- **Files received:** `Well noted. We have received the files.`
- **Revision in progress:** `Thank you. We are working on the revision and will update you shortly.`
- **Awaiting approval:** `The files are ready for your review. Please let us know if you approve or have further feedback.`
- **Files needed:** `Please share the files (or the Dropbox / Drive / WeTransfer link) so we can proceed.`

No Admin CRUD and no merge fields in this slice. Insert copies into the reply draft; it does not send.

### TicketPresence

`ticketId`, `userId`, `state` `VIEWING` | `REPLYING`, `updatedAt`. Ignore rows older than 20 seconds. Banner copy: `{name} is viewing this ticket` / `{name} is drafting a reply`. Not a hard lock. Do not audit every view.

## Classify order (first match wins)

Deterministic at ingest. Ollama may later **suggest** category; it must not override `actionable=false` auto-close.

1. Auto-Submitted / auto-reply / bounce (`mailer-daemon`, `postmaster`) → `OOO_BOUNCE`, `actionable=false`
2. Unmatched platform notification From-host (`lib/tickets/domain/platform-senders.ts`) → `SYSTEM_NOTIFICATION`, `actionable=false`. A matching POC/CC `ClientContact` on that From/customer email keeps the mail as work. `gmail.com`, `outlook.com`, and `*.onmicrosoft.com` are not platform hosts.
3. Narrow non-actionable system: download receipts, “viewed your file”, marketing noreply with **no** share URL → `SYSTEM_NOTIFICATION`, `actionable=false`
4. Portal mailbox → `NEW_ORDER` + `PORTAL`, actionable
5. Revision language or Frame.io comment **from a client/potential-client sender** → `REVISION`, actionable
6. Approval language → `APPROVAL`, actionable
7. Feedback language → `FEEDBACK`, actionable
8. monday.com item/assignment notifications **from a registered client contact** → `SYSTEM_NOTIFICATION`, **actionable**
9. Client mailbox + file-host share/delivery URL from a client/potential-client sender → `NEW_ORDER` + `EXTERNAL_LINK`, actionable
10. Else `COMMUNICATION` + `EMAIL`, actionable

Always extract:

- File URLs (hosts: `dropbox.com`, `dropboxusercontent.com`, `drive.google.com`, `docs.google.com`, `wetransfer.com`, `we.tl`, `canto.com`, `filecamp.com`, `frame.io`) → `TicketFileLink`
- `Pixofix Ref:`, `Ref:`, `Order:` → `projectReference` (digits/token after the label)
- Due phrases (`Due Date: 8/21 by 12 PM PST`) → `clientDueAt` if TZ is explicit (`PST`, `EST`, `EDT`, `PDT`, `UTC`, `GMT`); else `clientDueLabel` only. Do **not** assume `Asia/Dhaka` for a client “12 PM”.

Admin or assignee may edit category, channel, ref, due, and `actionable`.

Open counts: status `NEW` or `OPEN` and `actionable=true` only.

## Routes and IA

Workspace nav is specified in [assignment-availability](./2026-08-21-assignment-availability-design.md): Admin Support Desk, Assignment, Ticket Management, Upload/Download. Executive Support Desk, Ticket Management, Upload/Download, Clients. Assigned Task stays out of nav.

Redirects:

- `/workspace/assigned-task` → `/workspace/support-desk?view=mine` (executive)
- `/workspace/assignment` is the live Admin kanban (no Support Desk redirect)
- `/workspace/tickets` is Ticket Management Views (not a redirect; see [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md))
- Detail stays `/workspace/tickets/[ticketId]`

### Support Desk

The layout below is the original inbox screen. `/workspace/support-desk` now runs Shift Play ([2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md)). The 08-26 grouped dashboard is shipped history. Facets, Work vs Noise, search, paging and the empty/loading rules below no longer apply to that page.

Facets: All mailboxes | Client mail | Portal mail.

Views: All (Admin) | Unassigned (Admin, plus an executive peek) | Mine (executive default). Work (default) | Noise.

Existing status filter and search remain. `listTicketsForUser` must page (page size 50). No unbounded lists.

Counts (facet + role + Work unless Noise): Open / Pending / Solved (dashboard spec), SLA breached, Client due soon (due within 2 hours or past, still open/actionable). There is no In progress status.

Columns: number, mailbox short label, from (`customerEmail`), subject, category, project ref, status, priority, assignee, org SLA, client due.

Empty: mailbox-specific (“No Client mail tickets yet” / “No Portal mail tickets yet”) and Work vs Noise. Loading preserves table footprint. Recoverable error + retry.

Unassigned is the always-on Claim rail (Claim-first for executives: no row links until Claim). Assign-other stays on Assignment. Shift Play has no bulk bar. See [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md).

### Ticket detail

Thread (inbound / outbound / internal notes visually distinct). Mailbox that will send. Triage editors. **Assets** panel (links only). Related tickets by ref. Email attachments (existing download rules). Org SLA and client due shown separately; color client due when within 2 hours or past. Status form. **Send reply** vs **Add note**. Template chips. AI summary + **Insert suggested reply**. Presence banner. Loading / empty / error / pending on every new control.

Reply placeholder unchanged: “Write a reply. This is sent only after you click Send.” Notes: **Add note** never calls Gmail.

Desk and detail short-poll (interval ≤ 5s, same layout) so new mail can appear without Socket.io. Presence heartbeat on detail.

## Advisory AI

Extend Ollama + `AiInsight`. Do not add OpenAI.

- Skip `actionable=false`.
- Provider input: subject + recent thread text (oldest-first), hard cap (last 20 messages or 12_000 characters). Never log the prompt.
- Output: `summary` (thread, including long feedback) and `suggestedReply` (professional CS tone).
- UI: labeled generated; **Insert into draft**; optional **Regenerate** (re-queue; previous insight remains until new `READY`).
- Never auto-send, auto-assign, auto-close, or override noise auto-close.
- Ollama down: `FAILED`; templates, send, notes still work.
- Jobs stay off the ingest latency path.

## Gmail (this spec vs later connect)

Webhook already keys `EmailEvent` by mailbox `emailAddress`. Dual-mailbox OAuth is implemented; the factory still returns Fake when env tokens are missing.

When connecting for real (implemented 2026-08-22):

- `getGmailAdapter({ id, address })` — `RealGmailAdapter` when that mailbox’s refresh token is in env, otherwise `FakeGmailAdapter`. Least-privilege read/send/watch.
- Process `QUEUED` on push; backup worker poll ≤ 1000ms (today `WORKER_POLL_MS` default 5000ms would consume the whole budget).
- Target: under 5 seconds from Gmail inbox to row on an open desk after real Pub/Sub. Measure `internalDate` vs persist time; never log bodies.
- `sendReply` must appear in that mailbox’s Sent. Two watches. No historical import before `lastSuccessfulSyncAt`. Fail-open ingest and `messages.list` catch-up are [2026-09-08-always-on-gmail-ingest-design.md](./2026-09-08-always-on-gmail-ingest-design.md). Follow [gmail-pubsub.md](../../runbooks/gmail-pubsub.md) and [mailbox-reconnect.md](../../runbooks/mailbox-reconnect.md).
- 99.9% uptime is the office-server operational SLO ([office-server.md](../../runbooks/office-server.md)), not an in-app dashboard.

## Security and audit

Never log mail bodies, OAuth tokens, `AUTH_SECRET`, signed URLs, or suggested replies. Do not weaken `assertTicketAccess`. External file binaries stay at Dropbox/Canto/Drive; we store URLs. Host-volume encryption is the at-rest control; no new field-encryption project. `TicketStatusEvent` + `AuditLog` for assign, reply, status, triage edits — not every view.

## Out of scope

Microservices, OpenAI, Socket.io, IMAP/SMTP, round-robin, auto-merge of threads, fetching share-host files into MinIO, Order/job board, billing, portal API, silent SLA-minute change, view-level audit log, BullMQ/MinIO/ClamAV wiring, notifications/analytics shells, Admin template CRUD, RLS.

## Quality gates

Every new screen and action: loading, empty, error, disabled/pending. Unit tests for classify/extract/outbound-from-mailbox. Integration: dual-mailbox ingest, noise auto-close, manual assign still Admin-only. E2E: facets, Work vs Noise, executive forbidden from Assignment URL and Unassigned queries. `pnpm release:check`.
