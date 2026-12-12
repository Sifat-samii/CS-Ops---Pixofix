# Database integrity and hot-path indexes

Date: 2026-09-02  
Last updated: 2026-11-02  
Status: Approved, shipped  
Related: [authentication-and-database-security.md](../../authentication-and-database-security.md), [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md), [2026-09-02-shift-boundary-attendance-design.md](./2026-09-02-shift-boundary-attendance-design.md) (`OvertimeEntry.extraMinutes >= 0` after the later attendance migration), later `20260922120000_serialize_leave_overlap` (employee-row lock before the leave overlap check)

## Goal

Put the CS Ops invariants that already exist in TypeScript into PostgreSQL, record ticket activity against a real `ticketId` column, and add btree indexes that match Support Desk, Views, SLA, auto-close, and handover queries. Do not rewrite primary keys, enable RLS, or change product behavior of Assignment or Views.

## Database

- Keep the SQL-only partial unique `Ticket_mailboxId_gmailThreadId_open_key` (`status <> CLOSED`). Guard it with `IF NOT EXISTS` and an integration assertion against `pg_indexes`.
- Add nullable `AuditLog.ticketId` (FK to `Ticket`, `ON DELETE SET NULL`). Backfill from `details->>'ticketId'` where that ticket still exists.
- Partial unique: one open `AvailabilityInterval` per user (`endedAt IS NULL`).
- Trigger on `LeaveRequest`: PENDING/APPROVED ranges per user must not overlap (`daterange &&`). App overlap errors stay the user-facing copy. Later `20260922120000_serialize_leave_overlap` locks that employee’s `User` row (`FOR UPDATE`) before the range check so concurrent inserts cannot race under READ COMMITTED.
- Unique `lower(ClientContact.email)` where email is not null and `kind IN ('POC', 'CC')`. `INTERNAL` staff CCs (the same Pixofix address on many accounts) are excluded. App create/update maps POC/CC collisions to a domain error. Ingest sets `Ticket.clientId` from POC/CC only.
- CHECKs: `LeaveRequest.endDate >= startDate`, `RosterWeek.weekEnd >= weekStart`, `OvertimeEntry.extraMinutes > 0` in this migration (later relaxed to `>= 0` in `20260902120000_shift_boundary_attendance` so a running self-start may store `0` until the run ends), `DirectPair.userIdLow < userIdHigh`, `EmailEvent.status` in the known ingest set.
- Drop unused `ticket_number_seq`.
- Indexes (Prisma-declared where possible): Ticket `(workstream, actionable, status, createdAt)`, `(updatedAt)`, `(firstResponseDueAt)`, `(status, resolvedAt)`, `(clientId, createdAt)`; `TicketHandover(workDate, status)`; SOP FK columns; `Notification(userId, type, createdAt)`; partial `Notification(userId, createdAt) WHERE readAt IS NULL`; `AuditLog(ticketId, timestamp)`.
- SQL-only partial: `Ticket(firstResponseDueAt) WHERE firstRespondedAt IS NULL AND status <> 'CLOSED'`.

Out of this spec: RLS, timestamptz conversion, CUID rewrites, GRANT bootstrap, tag normalization, unique attachment `objectKey` (Messages forward copies share a key).

## Operators

Apply with `pnpm db:migrate` (`MIGRATION_DATABASE_URL`, `TEST_DATABASE_URL` unset). The unique/CHECK objects fail the migration if the live database already has duplicate POC/CC contact emails, two open availability intervals for one user, overlapping PENDING/APPROVED leave, `extraMinutes < 0` (this migration required `> 0`; shift-boundary then allows `0` for a running self-start), or invalid `EmailEvent.status`. Repeated `INTERNAL` staff addresses are allowed and are not blockers. The SQL is idempotent (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, constraint `DO` blocks) so a partial apply can be marked rolled back and retried; clean only true blockers, not INTERNAL staff CCs. App and worker pools use `DATABASE_POOL_MAX` (default 10).

## Application

- Ticket-related `auditLog.create` writes `ticketId`. `listTicketActivity` queries `ticketId` + action, not every matching action in the table.
- Ticket detail workspace selects message fields without `htmlBody`.
- `drainQueue` picks the next queued `CLIENT_SUPPORT` ticket in SQL (priority, then oldest). Portal tickets stay in Assignment Queue.
- SLA and auto-close workers process a bounded batch per tick.
- Prisma adapter sets a pool `max` from `DATABASE_POOL_MAX` (default 10).
