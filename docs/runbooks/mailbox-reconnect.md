# Mailbox reconnect

Last updated: 2026-08-31

Use this when Gmail returns 404 for `history.list`, watch expiry lapses, or an office mailbox is rotated.

The worker now recovers an expired history cursor automatically: it starts a fresh Gmail watch, lists messages since the last successful sync with a 24-hour overlap, ingests them idempotently, and only then advances the cursor. A deleted Gmail history record is skipped only when Gmail confirms that exact message no longer exists (404); later records continue processing.

## Verify automatic recovery

1. Open `/api/health` and inspect `checks.gmail` for the mailbox. `credentialsConfigured` must be `true`, `watchExpiry` must be in the future, and `lastSuccessfulSyncAt` should advance. `lastError` and `consecutiveFailureCount` identify a stalled mailbox without exposing mail content.
2. Open `/admin/email-events` (hidden from the Admin sidebar; type the path). Queued events retry automatically with capped backoff, and abandoned `PROCESSING` events are reclaimed after five minutes.
3. Confirm the worker heartbeat is current. The worker polls the durable database queue even when Redis/BullMQ is enabled, so a lost enqueue cannot strand a webhook event.
4. Send a test email to the mailbox and confirm exactly one ticket/message appears.

## Re-authorize only when credentials are invalid

1. Confirm the `EmailMailbox` row matches the live address.
2. Run `pnpm gmail:auth client` or `pnpm gmail:auth portal`. This renews `users.watch` and stores the new cursor. If a refresh token must be created, follow `gmail-pubsub.md` and keep it out of logs.
3. Restart the app and worker after changing `.env`.
4. Re-check `/api/health` and send a test message.

Do not manually move a cursor past a gap. Recovery is idempotent by Gmail message and thread identifiers, so overlapping reconciliation is safe and preferable to missing mail.
