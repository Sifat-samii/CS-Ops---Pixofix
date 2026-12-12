# Dead-letter replay

Last updated: 2026-11-02

Pub/Sub webhook rows stay in `EmailEvent`. The worker poll retries due `QUEUED` events with capped backoff. Leftover `FAILED` or `NEEDS_FULL_SYNC` rows (from earlier ingest) can still be replayed here. `syncMailbox` is fail-open and does not return a full-sync flag; `processGmailSyncJob` always marks the event `PROCESSED`.

Per-message ingest failures are `GmailIngestRetry`, not `EmailEvent`. Those retry eight times, then `DEAD` + Admin notify. Do not replay them with the command below.

## Replay

From the worker host, after confirming the mailbox and Gmail adapter are healthy:

```bash
pnpm tsx -e "import { replayFailedEmailEvents } from './lib/jobs/processors.ts'; console.log(await replayFailedEmailEvents())"
```

The command reprints only a count. It does not print email bodies, tokens, or customer content.

## If replay keeps failing

1. Check `/api/health` and worker logs for `worker_tick_failed`.
2. Confirm Pub/Sub OIDC audience and mailbox address.
3. Leave the event until the dependency is fixed. Do not delete uniqueness keys.
4. If Google returned `invalid_grant`, re-auth with `pnpm gmail:auth` on the office server only (`mailbox-reconnect.md`).
