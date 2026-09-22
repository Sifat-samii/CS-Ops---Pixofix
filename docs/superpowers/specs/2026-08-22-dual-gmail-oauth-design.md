# Dual real Gmail OAuth and watch

Date: 2026-08-22  
Last updated: 2026-09-08  
Status: Implemented

## Implementation status (2026-08-22)

Shipped: `RealGmailAdapter` behind `getGmailAdapter`, env refresh tokens, `pnpm gmail:auth`, worker `renewWatch` + 60s `history.list` fallback, Pub/Sub OIDC signature verification. Fake adapter remains when tokens are missing.

Implementation status (2026-09-08): fail-open ingest, `listMessagesSince` catch-up, and Admin stale notify live in [2026-09-08-always-on-gmail-ingest-design.md](./2026-09-08-always-on-gmail-ingest-design.md). This file stays authoritative for OAuth, watches, and the adapter factory.

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md) § Gmail, [gmail-pubsub.md](../../runbooks/gmail-pubsub.md), [mailbox-reconnect.md](../../runbooks/mailbox-reconnect.md).

## Goal

Both production mailboxes ingest live mail through Gmail `users.watch` + `history.list` and send replies from that mailbox’s Sent. `FakeGmailAdapter` remains the default whenever OAuth env is missing (tests and local without tokens).

## Mailboxes

| Purpose | Default address | Refresh token env |
|---|---|---|
| Client mail | `support@pixofix.com` | `GMAIL_CLIENT_MAIL_REFRESH_TOKEN` |
| Portal mail | `orderdatadesh@gmail.com` | `GMAIL_PORTAL_MAIL_REFRESH_TOKEN` |

Addresses are overridable via `GMAIL_CLIENT_MAIL_ADDRESS` and `GMAIL_PORTAL_MAIL_ADDRESS`. Matching is case-insensitive. Portal mail is a consumer Gmail account; Workspace domain-wide delegation is not used.

## Auth and config

One-time CLI, no Admin UI. Shared OAuth client plus one refresh token per mailbox:

- `GMAIL_OAUTH_CLIENT_ID`
- `GMAIL_OAUTH_CLIENT_SECRET`
- `GMAIL_PUBSUB_TOPIC` (`projects/{project}/topics/{topic}`)
- Existing `GMAIL_PUSH_AUDIENCE` / `GMAIL_PUSH_ISSUER`

Scopes: `https://www.googleapis.com/auth/gmail.readonly` and `https://www.googleapis.com/auth/gmail.send`.

`pnpm gmail:auth client|portal` runs loopback OAuth (`access_type=offline`, `prompt=consent`), prints the refresh token for `.env`, upserts `EmailMailbox`, calls `users.watch`, and writes `EmailSyncCursor.historyId` + `watchExpiry` from that watch. That historyId is the start cursor. **No historical backfill.**

If the refresh token is already in env, skip consent and only upsert + watch.

Never log mail bodies or OAuth tokens (the CLI may print a refresh token once so the operator can paste it).

## Adapter seam

Keep `GmailAdapter` in `lib/gmail/types.ts`. Change the factory to:

```ts
getGmailAdapter(mailbox: { id: string; address: string }): GmailAdapter
```

Return `RealGmailAdapter` when client id, client secret, and that mailbox’s refresh token are set. Otherwise `FakeGmailAdapter`.

`RealGmailAdapter`:

- `listHistory` — `users.history.list` with `historyTypes: ['messageAdded']`, paginate. HTTP 404 → `{ records: [], requiresFullSync: true, latestHistoryId: startHistoryId }`.
- `listMessagesSince` — `users.messages.list` with `after:<epoch> in:anywhere`, paginate. Used for catch-up after a history 404, a recover after `consecutiveFailureCount > 0`, or a `historyId` advance with no `messagesAdded`.
- `getMessage` — `users.messages.get` format `full`; parse MIME into `GmailMessage`. Fetch `attachmentId` parts. Skip unnamed parts.
- `sendReply` — `users.messages.send` with `threadId` and RFC822 `raw` (base64url).
- `renewWatch` — `users.watch` on `GMAIL_PUBSUB_TOPIC` with no label filter (INBOX and Sent). Expiration is Gmail’s millisecond timestamp.

## Cursor after watch

If a cursor `historyId` already exists, renew updates `watchExpiry` only. Do **not** advance `historyId` (that skips mail). If there is no cursor, set `historyId` from the watch response (first connect).

## Worker

Each poll still processes `QUEUED` `EmailEvent` rows. For mailboxes with real credentials:

1. If `watchExpiry` is null or within 24 hours, `renewWatch` and persist as above.
2. Call `syncMailbox` at most once per 60 seconds per mailbox (`GMAIL_FALLBACK_SYNC_MS`, default `60000`) so dropped Pub/Sub notifications still ingest. Do not create an `EmailEvent` for the fallback.

Compose **app** (send) and **worker** (sync/watch) both receive the Gmail env vars.

## Push auth

Keep claim checks (issuer, audience, expiry, subject). The webhook also verifies the OIDC **signature** with `google-auth-library`. No env flag to skip verification. Unit tests stub the signature verifier; unsigned fixtures stay valid against the claims helper only.

## Reconnect

`history.list` 404, a recover after `consecutiveFailureCount > 0`, or a `historyId` advance with no `messagesAdded` → worker catch-up via `messages.list` since `lastSuccessfulSyncAt` (24-hour overlap). Operator runs `pnpm gmail:auth <purpose>` only when the refresh token is dead. New watch `historyId` does not skip gap mail; catch-up is idempotent. See [2026-09-08-always-on-gmail-ingest-design.md](./2026-09-08-always-on-gmail-ingest-design.md).

## Out of scope

BullMQ, MinIO/ClamAV, RLS, Admin connect UI, historical import, storing tokens in Postgres.

## Quality gates

Unit tests for credentials selection, MIME parse, 404 → full sync, watch-due, cursor-after-watch, factory fake vs real. Existing `gmail-sync` integration still uses Fake. No live Gmail in CI. `pnpm release:check`.
