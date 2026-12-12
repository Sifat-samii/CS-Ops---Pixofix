# Office-server deployment

Last updated: 2026-11-03

TUUO CS Ops runs on the office server. Cloudflare Tunnel is the only public ingress ([edge-security-and-capacity.md](edge-security-and-capacity.md)). 99.9% availability is an operations SLO for this host, not an in-app dashboard.

## Topology

- `app` serves HTTPS through Cloudflare Tunnel on port 3000 inside the compose network.
- `worker` records `worker.lastTickAt` at the start and end of each tick, polls queued Pub/Sub `EmailEvent` rows (even when BullMQ is on), renews Gmail watches, runs the `history.list` / catch-up `messages.list` fallback, retries fail-open `GmailIngestRetry` rows, processes advisory AI jobs and SLA checks, auto-closes Solved tickets older than four days (`closeResolvedTickets`; never Gmail). Watch/Pub/Sub is the faster path; the worker poll must keep Client mail and Portal mail moving.
- PostgreSQL, Redis, MinIO, ClamAV, and Ollama stay on the private network. Do not publish their ports. `app` and `worker` wait on healthy postgres, redis, minio, and clamav. Ollama is not a start blocker; health may report `ai: degraded`.

## Start

1. Complete [production-launch-checklist.md](production-launch-checklist.md), copy `.env.example` to `.env`, and replace every placeholder.
2. Apply migrations with `MIGRATION_DATABASE_URL` in the environment Prisma
   CLI can see (`prisma.config.ts` does not read `APP_DATABASE_URL`):

```bash
pnpm db:migrate
```

3. Import employees (`pnpm db:import-employees`), then bootstrap one Admin
   interactively (`pnpm db:bootstrap-admin`). Import clients when needed
   (`pnpm db:import-clients`; skips internal names that already exist). Seed the native SOP library with `pnpm db:seed-sops`.
4. Run `pnpm release:check` on the office server from the exact revision being deployed.
5. Start production compose from the repo root:

```bash
docker compose -f infra/compose.prod.yml up -d
```

6. Confirm `/api/health` returns `{ "ready": true }`. Verify `checks.database`, both Gmail mailbox rows (credentials, watch, last sync), `checks.emailEvents`, `checks.queues.bullmqEnabled`, and a current `checks.workerLastTickAt`. AI may report `degraded` without making the app unready.

## Stop and update

After pulling schema changes, apply migrations before rolling the app (`pnpm db:migrate` with `MIGRATION_DATABASE_URL` in the Prisma CLI environment and `TEST_DATABASE_URL` unset). Runtime `APP_DATABASE_URL` does not apply migrations; a missing-table or missing-column error means the app database is behind the repo. Migration `20260902040000_database_integrity_and_indexes` adds `AuditLog.ticketId`, uniqueness and CHECK constraints, and hot-path indexes; it will refuse to apply if duplicate POC/CC client-contact emails or overlapping open availability/leave rows already exist. Repeated INTERNAL staff addresses (for example `danielle@pixofix.com` on many accounts) are expected and must not be deleted to “fix” the unique index. The SQL is idempotent (`IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` / constraint `DO` blocks), so a partial apply can be marked rolled back and retried. Migration `20260908120000_always_on_gmail_ingest` adds `GmailIngestRetry` for fail-open per-message ingest. Migration `20260922120000_serialize_leave_overlap` locks the employee row before the leave-range overlap check so concurrent PENDING/APPROVED requests cannot race under READ COMMITTED.

Migration `20261102120000_ticket_message_delivery` adds `TicketMessage.delivery` for replies saved locally as `HELD` (Not sent). Apply it before starting the current app: without it, opening ticket detail fails with Prisma `P2022` because `TicketMessage.delivery` is missing. Keep `OUTBOUND_EMAIL_ENABLED=false` in the app and worker environments until customer email is explicitly authorized; applying migrations does not enable sending.

```bash
docker compose -f infra/compose.prod.yml pull
docker compose -f infra/compose.prod.yml up -d --build
```

Roll the worker after the app so queued events keep the same schema.

After the rollout, complete the route and human-only email checks in the production launch checklist. If readiness fails, inspect container logs without printing environment values, OAuth tokens, mail bodies, or Redis/MinIO credentials.
