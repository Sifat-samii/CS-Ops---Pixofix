# Dead-letter replay

Failed Gmail events stay in `EmailEvent` with status `FAILED` or `NEEDS_FULL_SYNC`.

## Replay

From the worker host, after confirming the mailbox and Gmail adapter are healthy:

```bash
pnpm tsx -e "import { replayFailedEmailEvents } from './lib/jobs/processors.ts'; console.log(await replayFailedEmailEvents())"
```

The command reprints only a count. It does not print email bodies, tokens, or customer content.

## If replay keeps failing

1. Check `/api/health` and worker logs for `worker_tick_failed`.
2. Confirm Pub/Sub OIDC audience and mailbox address.
3. Leave the event in `FAILED` until the dependency is fixed. Do not delete uniqueness keys.
