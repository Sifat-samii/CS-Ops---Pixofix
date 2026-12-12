# Authentication and database security

Last updated: 2026-11-02

Task 3 uses Auth.js Credentials with encrypted, signed JWT session cookies.
A `UserSession` row is created at sign-in, `lastActiveAt` is refreshed while
the JWT is valid, and the row is revoked on logout. User Management reads those
rows for the active-session count and last-active time. The JWT cookie remains
the session secret; `UserSession` is activity metadata, not a second login
token.
`AUTH_SECRET`, `AUTH_RATE_LIMIT_SECRET`, and
`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` must be independent random secrets and
stable across application instances. Login failures are rate-limited in
PostgreSQL; the throttle key is an HMAC digest, not an employee ID.

`auth.ts` sets `trustHost` only when `AUTH_TRUST_HOST=true`. Local and
compose templates set that flag. If `AUTH_URL` is set, Auth.js rewrites
every request to that origin, so it must match the browser origin
exactly, including scheme, host, and port. Local `pnpm dev` binds
`0.0.0.0:3002` and leaves `AUTH_URL` unset so the same process works on
`http://localhost:3002` and `http://<lan-ip>:3002`. For local development,
`proxy.ts` builds redirects from `Host` / `X-Forwarded-Host`; when `AUTH_URL`
is set, it uses that canonical origin and ignores forwarded host headers.
Production compose requires `AUTH_URL` for the public HTTPS origin.
Playwright e2e still binds `127.0.0.1:3000` and sets `AUTH_URL`
to that loopback origin. A mismatched origin or missing trust flag
surfaces as `UntrustedHost`.

Database credentials are separated by responsibility:

- `APP_DATABASE_URL` is the Next.js and worker runtime principal
  (`lib/prisma.ts`, which loads `.env` via `dotenv` for `tsx` scripts).
  The worker compose service maps `WORKER_DATABASE_URL` into
  `APP_DATABASE_URL` inside the container.
- `WORKER_DATABASE_URL` is the worker's database principal in `.env` /
  compose. It is not read by `prisma.config.ts`.
- `MIGRATION_DATABASE_URL` is the schema migration principal.
- `TEST_DATABASE_URL` is disposable and must never target live data.

Prisma CLI (`pnpm db:migrate`, `prisma validate`, `prisma generate`)
reads `prisma.config.ts`. That file loads `.env` via `dotenv` and sets
`datasource.url` from `TEST_DATABASE_URL`, then `MIGRATION_DATABASE_URL`,
then `DATABASE_URL`. Empty values are ignored. It never reads
`APP_DATABASE_URL`. Leave `TEST_DATABASE_URL` unset unless a separate
test database exists, so local `migrate deploy` uses
`MIGRATION_DATABASE_URL`.

The `withDatabaseIdentity()` helper sets `app.current_user_id` with
transaction-local scope for employee-owned records. Ticket assignment,
messages, notifications, AI insight review, roster, leave, attendance,
overtime, company holidays, availability intervals, ticket presence, and
Internal Messages (`Conversation*`) now
reference `User`, but there are still no row-level security policies. This
document does **not** claim RLS protection for `User`, `Credential`,
`UserSession`, `AuditLog`, `LoginThrottle`, ticket models (`TicketAssignment`,
`TicketPresence`, `TicketFollower`, `TicketReadCursor`), availability (`AvailabilityInterval`), Messages models
(`Conversation`, `ConversationMember`, `DirectPair`, `ConversationMessage`,
`ConversationMention`, `ConversationReaction`, `ConversationAttachment`), or HR models
(`Shift`, `RosterWeek`, `RosterSlot`, `LeaveRequest`, `LeaveEntitlement`,
`AttendanceDay`, `CompanyHoliday`, `WeeklyHolidayWorkingDay`, `OvertimeEntry`); policies must be
introduced and tested with the models they protect.

Postgres does enforce application-layer duplicates that previously lived only
in TypeScript: at most one non-Closed ticket per Gmail thread, at most one
open `AvailabilityInterval` per user, non-overlapping PENDING/APPROVED leave
windows (the trigger locks the employee row in `20260922120000_serialize_leave_overlap`), unique `lower(ClientContact.email)` for POC and CC contacts, and `AuditLog.ticketId` for
ticket Activity. `lib/prisma.ts` sizes the runtime pool with `DATABASE_POOL_MAX`
(default 10).

`pnpm test:e2e` starts an isolated, loopback-only PGlite PostgreSQL server,
applies the checked-in migrations, creates two test-only users with Argon2id
credentials, and generates ephemeral Auth.js secrets before starting Next.js.
The Playwright suite signs in through the real Credentials provider; production
authentication is never bypassed, and development or production databases are
never used. Playwright exits unsuccessfully when no end-to-end tests are
discovered.
