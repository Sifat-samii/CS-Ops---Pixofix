# Office-server deployment

Last updated: 2026-08-22

TUUO CS Ops runs on the office server. Cloudflare Tunnel is the only public ingress. 99.9% availability is an operations SLO for this host, not an in-app dashboard.

## Topology

- `app` serves HTTPS through Cloudflare Tunnel on port 3000 inside the compose network.
- `worker` polls queued Gmail events, renews Gmail watch, runs the 60s `history.list` fallback, and processes advisory AI jobs.
- PostgreSQL, Redis, MinIO, ClamAV, and Ollama stay on the private network. Do not publish their ports.

## Start

1. Copy `.env.example` to `.env` and replace every placeholder.
2. Apply migrations with `MIGRATION_DATABASE_URL` in the environment Prisma
   CLI can see (`prisma.config.ts` does not read `APP_DATABASE_URL`):

```bash
pnpm db:migrate
```

3. Import employees (`pnpm db:import-employees`), then bootstrap one Admin
   interactively (`pnpm db:bootstrap-admin`). Import clients when needed
   (`pnpm db:import-clients`; skips internal names that already exist).
4. Start production compose from the repo root:

```bash
docker compose -f infra/compose.prod.yml up -d
```

5. Confirm `/api/health` returns `{ "ready": true }`. AI may report `degraded` without making the app unready.

## Stop and update

After pulling schema changes, apply migrations before rolling the app (`pnpm db:migrate` with `MIGRATION_DATABASE_URL` in the Prisma CLI environment and `TEST_DATABASE_URL` unset). Runtime `APP_DATABASE_URL` does not apply migrations; a missing-table error means the app database is behind the repo.

```bash
docker compose -f infra/compose.prod.yml pull
docker compose -f infra/compose.prod.yml up -d --build
```

Roll the worker after the app so queued events keep the same schema.
