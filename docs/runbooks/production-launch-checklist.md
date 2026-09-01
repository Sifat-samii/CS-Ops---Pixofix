# Production launch checklist

Last updated: 2026-09-01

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
- [ ] Confirm workers, ingest, AI, SLA, handover, SOP, analytics, and health checks do not call Gmail send APIs.
- [ ] Confirm first-response AI and templates insert draft text only. There is no auto-ack or automated Client response.

## Infrastructure and data

- [ ] PostgreSQL, Redis, MinIO, ClamAV, and Ollama are running inside the production compose network; none of their service ports are publicly exposed.
- [ ] `REDIS_URL` is set and `/api/health` reports `checks.queues.bullmqEnabled: true`.
- [ ] MinIO credentials and bucket are set; a clean attachment can be uploaded and downloaded through an authenticated ticket or Messages flow.
- [ ] ClamAV is healthy; an infected or quarantined test fixture is denied download.
- [ ] Complete a PostgreSQL backup and restore drill into a disposable database. Record restore duration and verify users, tickets, Messages, roster, SOPs, and handovers.
- [ ] Confirm volume backups cover PostgreSQL, Redis persistence, MinIO, ClamAV definitions, and Ollama data as required by the office recovery plan.

## Gmail and worker

- [ ] Configure the Client mailbox and Portal mailbox OAuth credentials separately, including both refresh tokens, the Pub/Sub topic/audience, and the exact `GMAIL_PUSH_SERVICE_ACCOUNT_EMAIL` selected on the push subscription.
- [ ] Verify both mailboxes appear in `/api/health` `checks.gmail` with credentials configured, current watch expiry, and advancing `lastSuccessfulSyncAt`. `checks.emailEvents` should not pile up `QUEUED`/`FAILED` rows.
- [ ] Send one inbound test message to each mailbox and verify each creates or updates the correct ticket without producing outbound Gmail.
- [ ] Confirm failed Gmail events are visible and replayable at `/admin/email-events` (hidden from the Admin sidebar; open the path directly).
- [ ] Confirm `checks.workerLastTickAt` advances and worker logs contain no secrets or mail bodies.

## Product acceptance

- [ ] Verify Admin and CS Executive sign-in, forced password change, server-side route denial, and Sign out.
- [ ] Verify Support Desk Shift Play: blockers, Recommended / Up next from live My Tickets, Claim-first Unassigned (rows are not links until Claim), both roles can **Claim**, **Release** from a Play card returns the ticket to the queue and cancels that ticket's pending handover, Admin floor + queue peek, `CLIENT_SUPPORT` only, no Portal facet / grouped table / bulk / Gmail from the desk. Manual **Send reply**, internal note, SLA, and attachment safety stay on ticket detail. Code still uses `takeTicket` / `view=mine`.
- [ ] Verify `/workspace/tickets` Views: flush two-pane list under the normal Ticket Management header (no session tabs); prebuilt plus Admin saved views; live rail counts; assignment-scoped executives; Admin **Manage** drawer (`#ticket-views-manager`); executives have no manager; bulk status/priority/Claim/Release and Admin assign; tag add/remove on Views only; table shows Requested (`createdAt`) and Last activity, not Tags or Followers. A bulk edit that contains one illegal move still applies the rest and names each rejected ticket number. Confirm an executive cannot see the Admin assign control **and** that `bulkTicketAction` assign is refused for a non-Admin session.
- [ ] Verify `/workspace/tickets/[ticketId]`: three-pane detail, **Send reply** / **Submit as** (Submit without a reply changes status; Closed is not an option; Submit is disabled when unchanged; follower-only executives can add notes but not Submit as), Closed disables the composer, **Create follow-up** Takes the actor. An actionable customer reply on Closed creates a follow-up (`followUpOfId`) and leaves Closed closed; Solved still reopens on the same row. Follow-up create and Solved auto-close send no Gmail. `?nba=` from Shift Play opens AI assist.
- [ ] Verify `/workspace/handover`: send keeps assignments on the outgoing executive; Decline leaves them unchanged; incoming **Accept** reassigns; pending handover blocks Sign-off.
- [ ] Verify `/sop` contains the native SOP-CS-01..04 library and ticket guidance. Completing a checklist sends no email.
- [ ] Verify Admin `/analytics`.
- [ ] Verify `/leave/history`: a CS executive sees only their own closed records; Admin sees all executives.
- [ ] Verify `/workspace/files` states that selected files remain local to the browser and are not server storage.
- [ ] Verify `/api/health` returns HTTP 200 with `ready: true`, database `ok`, queue mode, worker heartbeat, Gmail mailbox rows (credentials, watch, last sync), `emailEvents` counts, and Ollama `ok` or `degraded`.

## Launch and rollback

- [ ] Apply migrations with `MIGRATION_DATABASE_URL` while `TEST_DATABASE_URL` is unset; never use `APP_DATABASE_URL` for schema changes. A missing-table or missing-column error after a pull means migrate before rolling the app.
- [ ] Roll the app, then the worker, and repeat the health and inbound-mail checks.
- [ ] Keep the previous image or revision and the verified pre-launch backup available until acceptance is signed off.
- [ ] If readiness, inbound mail, authorization, or human-only email checks fail, stop the rollout and restore the last verified revision and database state before resuming service.
