<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes â€” APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` â€” verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# TUUO CS Ops

Last updated: 2026-08-24

Single Next.js App Router app for TUUO customer-support operations. Roles are contract values: `ADMIN` and `CS_EXECUTIVE`. Authorization is enforced on the server (`proxy.ts`, `lib/auth/guards.ts`, `lib/auth/authorization.ts`); hiding UI is not authorization. Visible brand is TUUO (`app/components/brand-logo.tsx`, `public/tuuo-logo.png`). Compose database name `pixofix_cs_ops`, npm package `pixofix-cs-ops`, and test mailbox `support@pixofix.test` are leftover identifiers â€” do not rename them as part of UI work.

## Start here

- [docs/authentication-and-database-security.md](docs/authentication-and-database-security.md) â€” Auth.js, principals, Prisma CLI URL, local host trust
- [docs/superpowers/specs/2026-08-16-cs-ops-foundation-workspace-design.md](docs/superpowers/specs/2026-08-16-cs-ops-foundation-workspace-design.md) â€” approved architecture and current implementation notes
- [docs/superpowers/specs/2026-08-16-team-module-design.md](docs/superpowers/specs/2026-08-16-team-module-design.md) â€” Admin Team directory, profiles, and account admin
- [docs/superpowers/specs/2026-08-17-team-profile-view-polish-design.md](docs/superpowers/specs/2026-08-17-team-profile-view-polish-design.md) â€” shipped Team member profile view polish
- [docs/superpowers/specs/2026-08-17-roster-leave-attendance-design.md](docs/superpowers/specs/2026-08-17-roster-leave-attendance-design.md) â€” Roster, Leave, and Attendance
- [docs/superpowers/specs/2026-08-18-roster-now-shift-badge-design.md](docs/superpowers/specs/2026-08-18-roster-now-shift-badge-design.md) â€” Current Roster this-week **Now** badge on the running shift header
- [docs/superpowers/specs/2026-08-17-attendance-clock-design.md](docs/superpowers/specs/2026-08-17-attendance-clock-design.md) â€” CS executive Present / Sign off
- [docs/superpowers/specs/2026-08-17-overtime-design.md](docs/superpowers/specs/2026-08-17-overtime-design.md) â€” Admin Overtime (assign immediately; pending auto OT shows on the roster until rejected)
- [docs/superpowers/specs/2026-08-17-company-holiday-design.md](docs/superpowers/specs/2026-08-17-company-holiday-design.md) â€” Admin company holidays (create, year grid, non-working day)
- [docs/superpowers/specs/2026-08-21-support-desk-workspace-design.md](docs/superpowers/specs/2026-08-21-support-desk-workspace-design.md) â€” Support Desk as the email workspace
- [docs/superpowers/specs/2026-08-22-internal-messages-design.md](docs/superpowers/specs/2026-08-22-internal-messages-design.md) â€” Internal Messages workspace (channels, 1:1 DMs, nav unread badge)
- [docs/runbooks/office-server.md](docs/runbooks/office-server.md) â€” office-server start/stop
- [docs/runbooks/production-launch-checklist.md](docs/runbooks/production-launch-checklist.md) â€” required production launch verification
- [docs/runbooks/gmail-pubsub.md](docs/runbooks/gmail-pubsub.md) â€” inbound mail
- [CONTEXT.md](CONTEXT.md) â€” product language
- `.env.example` â€” local template (copy to gitignored `.env`)
- [docs/superpowers/plans/2026-08-23-codex-handoff-phase-5-to-7.md](docs/superpowers/plans/2026-08-23-codex-handoff-phase-5-to-7.md) â€” Phase 5â€“7 implementation history
- [docs/superpowers/plans/2026-08-23-codex-agent-prompt.md](docs/superpowers/plans/2026-08-23-codex-agent-prompt.md) â€” paste-ready Codex prompt

## Routes

| Path | Who | Notes |
|------|-----|--------|
| `/` | public | Redirects to `/login` |
| `/login` | public | Employee ID + password |
| `/change-password` | signed-in | Forced when `mustChangePassword` |
| `/workspace/support-desk` | both | Default post-login landing. Mailbox facets (All / Client mail / Portal mail), Work vs Noise, Admin All/Unassigned/Mine, executive Mine + Unassigned peek. Intelligent rows (SLA chips, unread inbound, AI summary). Table/board toggle (`layout=board`). Admin unassigned peek links to Assignment â€” no inline assign. Executives **Take** unassigned tickets. |
| `/workspace/tickets` | both | **Ticket Management** â€” full ticket list with filters (Admin all; executive assigned). |
| `/workspace/tickets/[ticketId]` | both | Ticket detail (thread, reply send, internal note, triage, assets, templates, collapsible activity timeline). Marks read cursor on load. |
| `/workspace/files` | both | Local browser-only file preview. Selected files are not uploaded or stored on the server; ticket and Messages attachments use their separate authenticated scanned object-store flows |
| `/workspace/messages` | both | Internal Messages. Channels and 1:1 DMs. Admin-starred channels are default-starred for all members; personal overrides and DM stars are per user. Shared Online / Busy / On Break / Absent / blue Idle presence appears across people surfaces. Idle means an executive is signed in outside their running assigned shift and does not grant attendance or ticket eligibility. Unread badge on nav. Post-login remains Support Desk. |
| `/workspace/assignment` | ADMIN | Kanban assignment board: present executives (Busy/On Break), unassigned queue, drag or pick assignee. Requires assignee Busy or On Break. |
| `/workspace/templates` | ADMIN | Reply template CRUD per mailbox (merge fields on ticket detail **Insert**). |
| `/workspace/assigned-task` | CS_EXECUTIVE | Redirects to `/workspace/support-desk?view=mine` |
| `/roster` | both | Redirects to `/roster/current` |
| `/roster/current`, `/roster/history` | both | Dates left as compact weekday cards (**Today** / **Holiday** badges). Morning 07:00â€“15:00 / Evening 15:00â€“23:00 / Night 23:00â€“07:00 across the top. A shift always belongs to its `Asia/Dhaka` start date, so Sunday 23:00â€“Monday 07:00 is Sunday Night. This-week column headers use a **Today**-style current-state card (**Now** pill, matching border/fill/title) only when the running shiftâ€™s start date is inside the displayed week; the matching start-date cell uses that shift color (start inclusive, end exclusive). Next week and History do not. **People** rail on the right for Admin only (drop there to unassign). Executives see the published grid without the People list. Extra Admin-added shift types can be removed from the column header; the three base shifts cannot. Company-holiday cells are Closed. Assigned and pending auto overtime hours show as **OT 2.5h** only on that executiveâ€™s chip in the assigned shift cell; reject removes auto OT from the board. Admin assigns active CS executives only |
| `/roster/overtime` | ADMIN | Assign overtime on a current-week rostered shift (approved immediately); review auto overtime. Pending auto hours show on the roster until rejected. |
| `/leave` | both | Redirects to `/leave/requests` |
| `/leave/requests` | both | Admin reviews only (approve/reject). Executives submit and cancel their own. Request types Casual / Sick / Unpaid / Early only (`ANNUAL` retired) |
| `/leave/balances` | both | Year holiday columns (public catalog + company holidays) above leave balances; current month marked **Now**. Executives see only their own row (read-only). Types Casual / Sick / Unpaid / Early, default 5 days each; Admin can edit a personâ€™s limit. Admin can create a company holiday |
| `/leave/history` | both | Closed leave records. Admin sees all executives; CS executives see only their own history. CSV export is available when records exist |
| `/workspace/handover` | both | Shift ticket handover. Executives send selected open assigned tickets to an executive rostered on the next shift; tickets stay with the sender until incoming **Accept**. Decline/cancel leave assignments unchanged. Admin sees today's batches and uses Assignment for stuck work. Sign-off is blocked while open assigned work (including `RESOLVED`) or a sent `PENDING` handover remains |
| `/sop`, `/sop/[procedureId]` | both | Published CS Ops procedure library and session-only checklist wizard. Admin also sees drafts and can create, import, edit, reorder, publish, or delete procedures. Ticket detail suggests matching SOP-CS-01..03; SOP-CS-04 stays linked from the library/handover workflow, not ticket guidance |
| `/team` | ADMIN | Redirects to `/team/profile` |
| `/team/profile`, `/team/profile/[employeeId]`, `/team/user-management` | ADMIN | Team directory, member profile, account admin |
| `/employee`, `/employee/...` | ADMIN | Redirects to the matching `/team/...` path |
| `/attendance`, `/attendance/history` | ADMIN | Day board of active CS executives: status-count pills; Employee / Shift / read-only Status (no Off, no filter bar, no date column). Rostered people start **Absent** until they press **Present** on the header chip; Login / Sign-off / Late / Left early / Worked Hours fill from clock-in; Idle and OT stay blank/0. History lists past day counts and opens that day |
| `/clients` | both | Directory of support accounts. Search; filters for country, completeness, and House. Incomplete means no contact email. Header **Time zones** (both roles) groups clients by IANA clock with live local and Bangladesh time; weekday 09:00â€“17:00 local is **Open**, else **Sleeping**. Unmapped accounts sit in **Timezone not set**. |
| `/clients/new` | ADMIN | Create an account |
| `/clients/[clientId]` | both | Account card (contacts, notes, timezone). Admin can edit. |
| `/analytics` | ADMIN | Read-only 7-day / 30-day support metrics: open and resolved volume, SLA compliance and breaches, Work vs Noise, mailbox/category mix, and per-executive response performance |
| `/notice` | ADMIN | In-app notice CRUD. Pinned, unexpired notices appear on Support Desk for both roles; notices never send email |
| `/admin/email-events` | ADMIN | Failed Gmail event replay and excluded-sender settings |
| `/notifications` | both | In-app notification list (assignments, customer replies, SLA breaches). Header bell polls unread count every 10s. |
| `/profile` | CS_EXECUTIVE | Read-only own profile (same layout as Team member profile; no directory, no edit, no other people) |
| `/api/auth/[...nextauth]` | Auth.js | Credentials provider |
| `/api/webhooks/gmail` | Pub/Sub | OIDC-validated ingest |
| `/api/health` | public | Ready when database answers. Reports database, Ollama, Gmail watch age, BullMQ mode, and worker heartbeat without secrets or mail content; AI may be `degraded` |

Unknown or forbidden protected paths redirect to `/workspace/support-desk?notice=forbidden`.

## Critical code paths

- **Auth**: `auth.ts` â†’ `lib/auth/credentials.ts` â†’ `lib/auth/sessions.ts` (`UserSession`) â†’ `lib/prisma.ts` (`APP_DATABASE_URL`)
- **Route guard**: `proxy.ts` matcher â†’ `userCanAccessPath`
- **Shell chrome**: `app/components/app-shell.tsx` â€” header identity chip shows initials avatar, `name`, `designation`, and `employeeId` (not `AppRole`; no uploaded photo yet). CS executives click the chip for **Present** / **Sign off**. Left of that chip, **Time zones** opens a live client-clock popover (`app/components/client-time-zones.tsx`, `lib/clients/domain/time-zones.ts`). Header **bell** opens `/notifications` and shows unread count (`NotificationsBell`, 10s poll of `/api/notifications/unread-count`). Sidebar footer is an account chip (avatar, name, chevron) that opens SOP, dark/light appearance, and Sign out. Shared page title: `app/components/page-header.tsx`
- **Ticket domain**: `lib/tickets/domain/status.ts` (`NEW`, `OPEN`, `IN_PROGRESS`, `PENDING_CUSTOMER`, `ON_HOLD`, `RESOLVED`, `CLOSED`); classify/extract in `lib/tickets/domain/classify.ts` and extract helpers. Ticket kind is `category` + `intakeChannel`. A ticket is one Gmail thread `(mailboxId, gmailThreadId)`. Per-user unread inbound via `TicketReadCursor` (`markTicketRead` on detail load).
- **Ticket APIs**: `lib/tickets/server/ticket-service.ts`, `app/(protected)/tickets/actions.ts`. Support Desk: `app/components/support-desk.tsx`, optional board `support-desk-board.tsx`. Assignment board: `assignment-board.tsx`, `assignment-service.ts`. Ticket Management: `ticket-management.tsx`. Activity: `ticket-activity.ts` / `ticket-activity-panel.tsx`. Ticket detail presence: heartbeat + 5s poll via `app/api/presence/route.ts` (`POST` heartbeat, `GET ?ticketId=`), `app/components/ticket-presence-banner.tsx` (banner + reply collision disable).
- **Team**: `lib/team/domain`, `lib/team/server/team-service.ts`, `lib/team/server/presenters.ts`, `app/(protected)/team/actions.ts`, `app/components/team-profile.tsx`. Optional profile fields render `Not set`; metrics that do not exist render `Not available yet`. Edit inputs remain empty for null values. CS Executive `/profile` reuses `TeamProfileView` for the signed-in person only (`canManage={false}`).
- **Clients**: `lib/clients/domain`, `lib/clients/server/client-service.ts` (`listClients`, `listClientTimeZones`), `lib/clients/server/presenters.ts`, `app/(protected)/clients`, `app/components/client-directory.tsx`. `Client` + `ClientContact` (`POC` / `CC` / `INTERNAL`). CSV seed `pnpm db:import-clients` inserts by `internalName` and skips existing. Inbound tickets set nullable `clientId` when `customerEmail` matches a contact. Header time-zone board groups by IANA (`ianaTimeZone` + country), ticks in the browser, and uses office clock `Asia/Dhaka`.
- **Roster / leave / attendance**: `lib/hr/calendar.ts`, `lib/roster`, `lib/leave`, `lib/attendance`, `lib/overtime`, `app/(protected)/roster`, `leave`, `attendance`. Current roster board: `app/components/roster-board.tsx`. Overtime: `OvertimeEntry` + `assignOvertime` / `reviewOvertime` (assign requires a current-week `RosterSlot`; roster shows **OT** hours on that shift cell for `PENDING` and `APPROVED`; reject removes auto OT from the roster). Company holidays: `CompanyHoliday` + `createCompanyHoliday`. Leave balances: `listLeaveBalances({ viewerId })` returns the holiday year grid plus all active CS executives for Admin, or only the signed-in executiveâ€™s row. Leave limits: `LeaveEntitlement` + `updateLeaveLimits` (`CASUAL`, `SICK`, `UNPAID`, `EARLY`; default 5 days). Attendance: rostered people start `ABSENT`; CS executives clock in with **Present** (`clockInAt`) and **Sign off** (`signOffAt`); first shift login is `firstLoginAt`. Sign-off is server-blocked while actionable assigned work or a sent `PENDING` handover exists. Idle stays blank.
- **Handover**: `lib/handover/domain`, `lib/handover/server/handover-service.ts`, `app/(protected)/workspace/handover`, `app/components/handover-workspace.tsx`. Recipient eligibility comes from the published next-shift `RosterSlot` in `Asia/Dhaka`. Create keeps ticket ownership on the sender; only incoming **Accept** updates `TicketAssignment` with source `HANDOVER`. Decline/cancel do not change ownership. No handover path sends Gmail.
- **SOP knowledge base**: Prisma `SopProcedure` â†’ `SopScenario` â†’ `SopStep`; `lib/sop/server/sop-service.ts`, `sop-seed.ts`, `sop-matcher.ts`; `app/(protected)/sop`; `app/components/sop-library.tsx`, `sop-editor.tsx`, `sop-wizard.tsx`, `ticket-guidance-panel.tsx`. `pnpm db:seed-sops` idempotently installs SOP-CS-01..04. Admin-only writes are enforced in actions and services. Wizard completion is session-only and never mutates tickets or sends Gmail.
- **Analytics / notices**: `lib/analytics/server/support-metrics.ts` aggregates read-only range metrics for `/analytics`. Prisma `Notice` + `lib/notices/server/notice-service.ts` back Admin CRUD at `/notice`; both roles can read active notices and pinned notices render in `app/components/support-desk.tsx`. Neither feature sends Gmail.
- **Health / worker heartbeat**: `app/api/health/route.ts` reports non-secret dependency state. `worker.ts` updates `SystemSetting` key `worker.lastTickAt` through `lib/health/worker-heartbeat.ts`; readiness remains database-driven.
- **Mail ingest**: `POST /api/webhooks/gmail` â†’ `EmailEvent` upsert â†’ `gmailSyncQueue` / `worker.ts` poll of `QUEUED` â†’ `lib/gmail/sync.ts` â†’ Prisma
- **Messages**: Spec [2026-08-22-internal-messages-design.md](docs/superpowers/specs/2026-08-22-internal-messages-design.md). Plan [2026-08-22-internal-messages.md](docs/superpowers/plans/2026-08-22-internal-messages.md). Prisma `Conversation*`, `lib/messages/domain`, `lib/messages/server` (`unreadCount`, channels, DMs, send, threads, search, attachments, persisted stars), `app/(protected)/messages/actions.ts`, `app/api/messages/*` (sync, rail, unread-count), workspace UI (`messages-workspace`, rail, timeline, composer), nav unread badge (`MessagesUnreadBadge`, 10s poll). `Conversation.defaultStarred` is the Admin channel default; nullable `ConversationMember.starredOverride` is personal. Messages and handover consume the shared `PresenceProvider`; do not introduce module-local presence. Do not reuse `TicketMessage`, ticket `Attachment`, or the unused `Notification` model.
- **Prisma CLI**: `prisma.config.ts` (not the app runtime URL)
- **Schema**: `prisma/schema.prisma`

## Local setup (operators)

1. Copy `.env.example` to `.env` and replace every `replace-with-...` value. Do not commit `.env`.
2. Prisma migrate deploy (`pnpm db:migrate`) loads `.env` and reads **`TEST_DATABASE_URL`**, then **`MIGRATION_DATABASE_URL`**, then **`DATABASE_URL`** from `prisma.config.ts`. It does **not** use `APP_DATABASE_URL`. The example file includes `TEST_DATABASE_URL` for integration tests; comment it out or leave it empty in `.env` when migrating the app database, unless a separate test database exists.
3. Runtime (`next dev`, login, worker) uses **`APP_DATABASE_URL`**.
4. Set `AUTH_TRUST_HOST=true` for local Auth.js. `pnpm dev` listens on **0.0.0.0:3002** so office PCs can use `http://<lan-ip>:3002`. Leave `AUTH_URL` unset locally; Auth.js then trusts the browser Host (localhost or that LAN IP). Pin `AUTH_URL` only for a single canonical origin (production HTTPS, Playwright). A mismatched origin or missing trust flag surfaces as `UntrustedHost`. Next.js `allowedDevOrigins` already allows private IPv4 ranges; add `ALLOWED_DEV_ORIGINS` for extra hostnames. Allow inbound TCP **3002** on the host firewall. Playwright e2e uses `127.0.0.1:3000` by default (`E2E_PORT` overrides).
5. Seed: `pnpm db:import-employees`, then `pnpm db:bootstrap-admin`. Optional client directory: `pnpm db:import-clients`.
6. Optional **local-only**: `pnpm db:activate-all '<password>'` sets every imported user `ACTIVE` with that shared password and does not force a password change. Do not run this against production.
7. Checks: `pnpm release:check` (`lint`, `typecheck`, `prisma:validate`, unit, integration, e2e, build).

The compose template uses database name `pixofix_cs_ops` and separate app/worker/migration principals. A single local PostgreSQL user and a differently named database work only if every URL in `.env` points at that same reachable instance.

## Known gaps

- BullMQ activates when `REDIS_URL` is set; local dev without Redis keeps in-memory queues.
- `getGmailAdapter` uses `RealGmailAdapter` when mailbox OAuth credentials exist; otherwise `FakeGmailAdapter`.
- MinIO and ClamAV adapters activate when their env vars are set; otherwise local file store (dev) or in-memory fallbacks apply.
- **Human-only client email:** Outbound to customers only via explicit **Send reply** on ticket detail; no auto-ack or worker-sent mail. See `docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md`. First-response panel inserts AI/template text into draft only.
- No RLS policies yet (`withDatabaseIdentity()` is prepared only).
- Upload/Download Manager is intentionally frontend-only: selected files stay in that browser session and are not a shared drive.
- Internal Messages isolation: do not reuse `TicketMessage`, ticket `Attachment`, or the unused `Notification` model.

