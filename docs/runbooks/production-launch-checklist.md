# Production launch checklist

Last updated: 2026-08-24

Use this checklist for the initial TUUO CS Ops launch and every production cutover that changes the database, Gmail integration, or worker pipeline. Record the revision, operator, date, and evidence outside the repository.

## Release and configuration

- [ ] Pin the exact Git revision and confirm the working tree is clean.
- [ ] Run `pnpm release:check` on the office server; lint, typecheck, Prisma validation, unit, integration, E2E, and build all pass.
- [ ] Replace every `.env` placeholder with production values. Do not paste secrets into tickets, chat, screenshots, logs, or this checklist.
- [ ] Set stable, distinct `AUTH_SECRET`, `AUTH_RATE_LIMIT_SECRET`, and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`; set the canonical HTTPS `AUTH_URL`.
- [ ] Confirm app, worker, and migration database principals are separate and least-privileged.

## Human-only Client email

- [ ] Confirm outbound Client email exists only in `sendTicketReply`, reached from `replyToTicketAction` after a signed-in human presses **Send reply**; ticket authorization must complete before Gmail is called.
- [ ] Retain passing evidence for `tests/unit/outbound-policy.test.ts` and `tests/integration/human-only-outbound.test.ts` from `pnpm release:check`.
- [ ] Confirm workers, ingest, AI, SLA, handover, SOP, analytics, notices, and health checks do not call Gmail send APIs.
- [ ] Confirm first-response AI and templates insert draft text only. There is no auto-ack or automated Client response.

## Infrastructure and data

- [ ] PostgreSQL, Redis, MinIO, ClamAV, and Ollama are running inside the production compose network; none of their service ports are publicly exposed.
- [ ] `REDIS_URL` is set and `/api/health` reports `checks.queues.bullmqEnabled: true`.
- [ ] MinIO credentials and bucket are set; a clean attachment can be uploaded and downloaded through an authenticated ticket or Messages flow.
- [ ] ClamAV is healthy; an infected or quarantined test fixture is denied download.
- [ ] Complete a PostgreSQL backup and restore drill into a disposable database. Record restore duration and verify users, tickets, Messages, roster, SOPs, notices, and handovers.
- [ ] Confirm volume backups cover PostgreSQL, Redis persistence, MinIO, ClamAV definitions, and Ollama data as required by the office recovery plan.

## Gmail and worker

- [ ] Configure the Client mailbox and Portal mailbox OAuth credentials separately, including both refresh tokens, the Pub/Sub topic/audience, and the exact `GMAIL_PUSH_SERVICE_ACCOUNT_EMAIL` selected on the push subscription.
- [ ] Verify both mailboxes appear in `/api/health` with current watch expiry data.
- [ ] Send one inbound test message to each mailbox and verify each creates or updates the correct ticket without producing outbound Gmail.
- [ ] Confirm failed Gmail events are visible and replayable at `/admin/email-events`.
- [ ] Confirm `checks.workerLastTickAt` advances and worker logs contain no secrets or mail bodies.

## Product acceptance

- [ ] Verify Admin and CS Executive sign-in, forced password change, server-side route denial, and Sign out.
- [ ] Verify Support Desk Client/Portal and Work/Noise facets, assignment, Take, manual Send reply, internal note, SLA state, and attachment safety.
- [ ] Verify `/workspace/handover`: send keeps assignments on the outgoing executive; Decline leaves them unchanged; incoming **Accept** reassigns; pending handover blocks Sign-off.
- [ ] Verify `/sop` contains the native SOP-CS-01..04 library and ticket guidance. Completing a checklist sends no email.
- [ ] Verify Admin `/analytics` and `/notice`; confirm a pinned unexpired notice appears on Support Desk without email.
- [ ] Verify `/leave/history`: Admin sees all closed records and a CS executive sees only their own.
- [ ] Verify `/workspace/files` states that selected files remain local to the browser and are not server storage.
- [ ] Verify `/api/health` returns HTTP 200 with `ready: true`, database `ok`, queue mode, worker heartbeat, Gmail watch rows, and Ollama `ok` or `degraded`.

## Launch and rollback

- [ ] Apply migrations with `MIGRATION_DATABASE_URL` while `TEST_DATABASE_URL` is unset; never use `APP_DATABASE_URL` for schema changes.
- [ ] Roll the app, then the worker, and repeat the health and inbound-mail checks.
- [ ] Keep the previous image or revision and the verified pre-launch backup available until acceptance is signed off.
- [ ] If readiness, inbound mail, authorization, or human-only email checks fail, stop the rollout and restore the last verified revision and database state before resuming service.
