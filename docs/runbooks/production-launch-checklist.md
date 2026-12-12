# Production launch checklist

Last updated: 2026-11-02

Use this checklist for the initial TUUO CS Ops launch and every production cutover that changes the database, Gmail integration, or worker pipeline. Record the revision, operator, date, and evidence outside the repository.

## Release and configuration

- [ ] Pin the exact Git revision and confirm the working tree is clean.
- [ ] Run `pnpm release:check` on the office server; lint, typecheck, Prisma validation, unit, integration, E2E, and build all pass.
- [ ] Run `pnpm audit --prod --audit-level moderate` against the locked dependencies and review any new advisories.
- [ ] Replace every `.env` placeholder with production values. Do not paste secrets into tickets, chat, screenshots, logs, or this checklist.
- [ ] Set stable, distinct `AUTH_SECRET`, `AUTH_RATE_LIMIT_SECRET`, and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`; set the canonical HTTPS `AUTH_URL`.
- [ ] Confirm app, worker, and migration database principals are separate and least-privileged.
- [ ] Apply `20260922120000_serialize_leave_overlap` with the migration principal; it serializes overlapping leave checks for each employee under concurrent requests.
- [ ] Apply `20261102120000_ticket_message_delivery` (`TicketMessage.delivery` `SENT` / `HELD`). Existing rows default to `SENT`.
- [ ] Set `DATABASE_POOL_MAX` for both app and worker (default 10 per process). After this revision, `pnpm db:migrate` applies `20260902040000_database_integrity_and_indexes`, `20260902120000_shift_boundary_attendance` (`OvertimeEntry.startedAt` / `endedAt`, `TicketRelease.cause`), and `20260908120000_always_on_gmail_ingest` (`GmailIngestRetry`). Integrity fails if the database already has duplicate POC/CC contact emails, two open availability intervals for one user, overlapping PENDING/APPROVED leave, or overtime `extraMinutes` below 0. After shift-boundary, the overtime CHECK is `>= 0` so a running self-start may store 0 until the run ends. Repeated INTERNAL staff addresses are allowed and are not blockers. The SQL is idempotent, so a partial apply can be retried after Prisma marks the migration rolled back. Fix only true blocking rows before retrying.

## Human-only Client email

- [ ] Confirm `OUTBOUND_EMAIL_ENABLED` is unset or not exactly `true` until live outbound is intended. `/api/health` `outboundEmail` must report `disabled` during testing.
- [ ] Confirm outbound Client email exists only in `sendTicketReply`, reached from `replyToTicketAction` after a signed-in human presses **Send reply**; ticket authorization must complete before Gmail is called. While the switch is off, that path writes `TicketMessage.delivery=HELD` and never calls Gmail.
- [ ] Retain passing evidence for `tests/unit/outbound-gate.test.ts`, `tests/unit/outbound-policy.test.ts`, and `tests/integration/human-only-outbound.test.ts` from `pnpm release:check`.
- [ ] Confirm workers, ingest, AI, SLA, handover, SOP, analytics, and health checks do not call Gmail send APIs.
- [ ] Confirm first-response AI and templates insert draft text only. There is no auto-ack or automated Client response.

## Infrastructure and data

- [ ] Complete [edge security and capacity](edge-security-and-capacity.md): canonical HTTPS hostname, tunnel route, WAF managed rules, credential-callback rate limit, and dynamic-response cache bypass. Record Cloudflare rule IDs and test results outside the repository.
- [ ] PostgreSQL, Redis, MinIO, ClamAV, and Ollama are running inside the production compose network; none of their service ports are publicly exposed. `app` and `worker` `depends_on` postgres, redis, minio, and clamav (`service_healthy`). Ollama is not a start blocker.
- [ ] `REDIS_URL` is set and `/api/health` reports `checks.queues.bullmqEnabled: true`.
- [ ] MinIO credentials and bucket are set; a clean attachment can be uploaded and downloaded through an authenticated ticket or Messages flow.
- [ ] ClamAV is healthy; an infected or quarantined test fixture is denied download.
- [ ] Complete a PostgreSQL backup and restore drill into a disposable database. Record restore duration and verify users, tickets, Messages, roster, SOPs, and handovers.
- [ ] Confirm volume backups cover PostgreSQL, Redis persistence, MinIO, ClamAV definitions, and Ollama data as required by the office recovery plan.

## Gmail and worker

- [ ] Configure the Client mailbox OAuth credentials, the Pub/Sub topic/audience, and the exact `GMAIL_PUSH_SERVICE_ACCOUNT_EMAIL` selected on the push subscription. Portal mailbox credentials may stay in `.env` but portal ingest is paused (`mailboxIngestEnabled`); do not expect portal tickets until the separate order flow.
- [ ] Verify the Client mailbox appears in `/api/health` `checks.gmail` with credentials configured, current watch expiry, and advancing `lastSuccessfulSyncAt`. `lastError` and `consecutiveFailureCount` stay clear on a healthy poll. `checks.emailEvents` should not pile up `QUEUED`/`FAILED` rows. The worker poll is the path that must keep ingesting; watch/Pub/Sub is the faster path.
- [ ] Send one inbound test message to the Client mailbox and verify it creates or updates the correct ticket without producing outbound Gmail. Portal test mail must not create a ticket while ingest is paused.
- [ ] Confirm Pub/Sub `EmailEvent` rows are visible and replayable at `/admin/email-events` (hidden from the Admin sidebar; open the path directly). Per-message ingest failures write `GmailIngestRetry` (not that page) and notify Admins after eight retries.
- [ ] Confirm `checks.workerLastTickAt` advances at the start of each tick and worker logs contain no secrets or mail bodies. Re-auth, if needed, is `pnpm gmail:auth` on the office server only.

## Product acceptance

- [ ] Verify Admin and CS Executive sign-in, forced password change, server-side route denial, and Sign out.
- [ ] Verify Support Desk Shift Play: blockers, Recommended / Up next from live My Tickets, always-on right-hand **Claim** rail (Claim-first: rows are not links until Claim; successful Claim opens the ticket), both roles can **Claim**, executive **Release** from a Play card requires a short reason (`TicketRelease`), Admin Release is one-click, Admin floor lists every active CS executive (including Offline; Admins, disabled, and pending-activation stay off) and **Recent releases**. My Tickets, the Admin floor, and Queue / Queue peek are client-support only (no Client / Portal switch). Auto-assign stays `CLIENT_SUPPORT` only. No grouped table / bulk / Gmail from the desk. Manual **Send reply**, internal note, SLA, and attachment safety stay on ticket detail. Code still uses `takeTicket` / `view=mine`.
- [ ] Verify `/workspace/tickets` Views: flush two-pane list under the normal Ticket Management header (no session tabs); prebuilt plus Admin saved views; live rail counts; assignment-scoped executives; Admin **Manage** drawer (`#ticket-views-manager`, `xl:w-[28rem]`; create from Name, no slug field); executives have no manager; bulk status/priority/tag add/remove; **Claim** / **Release** Admin-only in the DOM and in `bulkTicketAction` (`VIEWS_QUEUE_FORBIDDEN` for executives); Admin assign; table shows Requested (`createdAt`) and Last activity, not Tags or Followers. Views list client-support mail only; Admin **Client mail** / **Portal mail** views are retired (`client-mail` / `portal-mail` reserved). A bulk edit that contains one illegal move still applies the rest and names each rejected ticket number. Confirm an executive cannot see Claim/Release or the Admin assign control **and** that `bulkTicketAction` take/release/assign is refused for a non-Admin session.
- [ ] Verify `/workspace/tickets/[ticketId]`: three-pane detail, **Send reply** / **Submit as** (Submit without a reply changes status; Closed is not an option; Submit is disabled when unchanged; follower-only executives can add notes but not Submit as), Closed disables the composer, **Create follow-up** Takes the actor. An actionable customer reply on Closed creates a follow-up (`followUpOfId`) and leaves Closed closed; Solved still reopens on the same row. Follow-up create and Solved auto-close send no Gmail. The right rail opens **Client details** by default (AI assist stays on the icon strip).
- [ ] Verify `/workspace/assignment` (Admin): Current / Next / Previous / All tabs; sticky Queue of client-support mail only (no Client / Portal switch); executive columns stay mixed; column headers show the published shift tag (All tags Current, then Next, then Previous, then other published slots today or last night); columns ordered by shift start then name with unrostered last; drop and Assign/Reassign stay Present (Online / Busy / On Break). Executives hitting the path are forbidden.
- [ ] Verify `/workspace/handover`: send keeps assignments on the outgoing executive; Decline leaves them unchanged; incoming **Accept** reassigns; pending handover blocks **manual** Sign-off. Auto Sign off skips that block, returns leftover tickets (`TicketRelease.cause` `AUTO_SIGN_OFF`), and Admin sees today’s **Returned after auto sign-off** strip.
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
