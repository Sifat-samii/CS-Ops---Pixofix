# Always-on Gmail ingest

Date: 2026-09-08  
Last updated: 2026-09-08  
Status: Approved, shipped  
Related: [2026-08-22-dual-gmail-oauth-design.md](./2026-08-22-dual-gmail-oauth-design.md), [gmail-pubsub.md](../../runbooks/gmail-pubsub.md), [mailbox-reconnect.md](../../runbooks/mailbox-reconnect.md), [2026-08-23-human-only-client-email-policy.md](./2026-08-23-human-only-client-email-policy.md)

## Implementation status (2026-09-08)

Shipped: fail-open per-message ingest (`GmailIngestRetry`), `messages.list` catch-up after history 404, `consecutiveFailureCount > 0`, or a `historyId` advance with no `messagesAdded`, Admin stale / `InvalidGrant` notify (`gmail-stale:${mailboxId}`, 24h), worker heartbeat at the start of each tick. Tokens stay user OAuth; re-auth is `pnpm gmail:auth` on the office server only. Workspace DWD is out of scope.

## Goal

Client mail (`support@pixofix.com`) and Portal mail (`orderdatadesh@gmail.com` / `cs.datadesh@gmail.com`) stay ingesting 24/7. One bad Gmail record cannot pause later mail. The worker poll is the path that must keep moving; watch + Pub/Sub stay a faster path. After any mailbox-level gap, `messages.list` since `lastSuccessfulSyncAt` (minus 24 hours) fills missed mail. Active Admins are notified when a mailbox is stale or Google returns `invalid_grant`.

This is not a promise that Google will never lock a user refresh token. There is no Workspace admin, so domain-wide delegation is out of scope. Re-auth is `pnpm gmail:auth` on the office server only.

## Locked decisions

- Fail-open per Gmail message: ingest successes; enqueue failures on `GmailIngestRetry`; advance `historyId` only when every listed id is handled (ingested, confirmed 404, or queued/dead-lettered).
- Catch-up uses `listMessagesSince` (`after:<epoch> in:anywhere`), not `history.list` alone. History 404, a recover after `consecutiveFailureCount > 0`, or a `historyId` advance with no `messagesAdded` triggers catch-up.
- Chunk 50 pending `getMessage` calls per `syncMailbox` so the worker stays alive. Heartbeat runs at the start of each worker tick. A recover/`messages.list` catch-up stays armed (`consecutiveFailureCount >= 1`) until that listed set is fully handled.
- Retry: 8 attempts, backoff `min(15m, 5s * 2^(attempt-1))`, then `DEAD` + Admin notify. Cursor already advanced.
- Stale notify: `lastError` set and `lastSuccessfulSyncAt` missing or older than 5 minutes, or `InvalidGrant`. Dedupe `gmail-stale:${mailboxId}` 24h. Executives are not paged.
- Human-only outbound unchanged. Workers never `sendReply`.
- Redis / BullMQ is not required for ingest. Durable Pub/Sub rows stay `EmailEvent`.

## Runtime

1. Worker heartbeat.
2. Process `QUEUED` `EmailEvent` rows (existing).
3. `maintainGmailMailboxes`: renew watch if due; poll `syncMailbox` per mailbox (`GMAIL_FALLBACK_SYNC_MS`, default 60s).
4. `processGmailIngestRetries` (due `QUEUED` rows, cap 25).
5. Heartbeat again.

`syncMailbox`:

1. Stamp `lastAttemptAt`.
2. `listHistory`. If `requiresFullSync`, the cursor had `consecutiveFailureCount > 0`, or history returned no `messagesAdded` but `latestHistoryId` moved, `renewWatch` (when full sync) and `listMessagesSince(lastSuccessfulSyncAt - 24h)`.
3. Drop ids already on `TicketMessage` for that mailbox or already on `GmailIngestRetry`.
4. Ingest up to 50 remaining records. Confirmed Gmail 404 skips. Any other throw upserts `GmailIngestRetry` `QUEUED` with `safeErrorCategory` (map `invalid_grant` → `InvalidGrant`).
5. If unprocessed pending ids remain, leave `historyId` in place and do not set `lastSuccessfulSyncAt`.
6. If the listed set is fully handled, write `historyId`, optional `watchExpiry`, `lastSuccessfulSyncAt`, clear `lastError`, zero `consecutiveFailureCount`.
7. Mailbox-level listing/auth/network errors do not advance the cursor; increment `consecutiveFailureCount`; set `lastError`; notify Admins if stale or `InvalidGrant`.

## Data

New model `GmailIngestRetry`: `mailboxId`, `gmailMessageId`, `gmailThreadId`, `status` (`QUEUED` | `DEAD`), `attemptCount`, `lastError`, `nextAttemptAt`. Unique `(mailboxId, gmailMessageId)`. Do not reuse `EmailEvent` (that is Pub/Sub `providerEventId`).

## Ops

Never sign into mailbox Google accounts on floor PCs. Tokens only in office-server `.env`. Only an Admin on that server runs `gmail:auth`. After a healthy token, catch-up is automatic.

## Out of scope

Workspace DWD, moving Portal mail off `@gmail.com`, making Redis required, dropping Pub/Sub, auto-ack, historical import before `lastSuccessfulSyncAt`.

## Quality gates

Integration: fail-open later mail + retry row; chunk leaves `historyId` until the listed set is handled; catch-up after full sync still idempotent; catch-up when `historyId` moves with no `messagesAdded`. Unit: `safeErrorCategory` maps `invalid_grant`. No live Gmail in CI. `pnpm release:check`.
