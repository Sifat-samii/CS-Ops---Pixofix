# Always-on Gmail ingest implementation plan

> Spec: [2026-09-08-always-on-gmail-ingest-design.md](../specs/2026-09-08-always-on-gmail-ingest-design.md)

## Task 1: Schema

Add `GmailIngestRetry` and `EmailMailbox.ingestRetries`. Migration `20260908120000_always_on_gmail_ingest`.

## Task 2: Error category + fail-open sync

Move `safeErrorCategory` to `lib/gmail/errors.ts` (`InvalidGrant` for `invalid_grant`). Rewrite `syncMailbox` per the spec (chunk 50, retry enqueue, no `GmailSyncBatchError` on per-message failure).

## Task 3: Retry worker + Admin notify

`processGmailIngestRetries` and `notifyMailboxUnhealthy` (active Admins, `SYSTEM`). Wire both from `maintain` / `worker.ts`. Heartbeat at the start of `tick`.

## Task 4: Tests and docs

gmail-sync integration + errors unit. Update runbooks, dual-oauth reconnect line, `AGENTS.md` ingest bullet.
