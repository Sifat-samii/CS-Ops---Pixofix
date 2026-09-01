# TUUO CS Ops Foundation and Workspace Design

Last updated: 2026-09-01

## Status and scope

This document records the approved architecture for one TUUO CS Ops application. The implementation scope covered by the initial foundation is limited to project tooling, the root redirect, the login route, shared visual tokens, and local infrastructure definitions. Authentication, the complete admin shell, ticket workflows, background processing, storage integration, AI features, and operational deployment are later implementation work.

The product has two application roles:

- `ADMIN` manages users, configuration, queues, and operational oversight.
- `CS_EXECUTIVE` works assigned customer-support tickets and uses the workspace tools permitted to that role.

Role names are contract values. Authorization must be enforced on the server for protected data and actions; hiding controls in the browser is not authorization.

## Application and authentication

TUUO CS Ops is one Next.js App Router application, not separate admin and executive applications. It presents role-appropriate navigation and capabilities from a shared codebase.

Users sign in with an employee ID and password. Employee IDs are stable login identifiers. Passwords are stored only as strong password hashes and are never logged, returned by an API, embedded in client bundles, or committed to the repository. Authentication uses secure server-managed sessions, secure and HTTP-only cookies in production, rate limiting for sign-in attempts, and generic invalid-credential responses that do not reveal whether an employee ID exists. Protected routes and mutations deny access by default when role or session state is unclear.

## Visual foundation and workspace behavior

The interface follows the approved Figma Make direction: a dark, information-dense admin shell with clear hierarchy, restrained decoration, and responsive interaction feedback. The foundation tokens are:

- Background: `#070A12`
- Surface: `#0B101B`
- Card: `#101624`
- Primary text: `#EEF3FF`
- Muted text: `#8B97B3`
- Accent: `#3B82F6`
- Supporting cyan: `#38BDF8`
- Font: Inter
- Type scale: 14px body, 13px chrome/tables, 11px labels, compact page titles in the sticky `h-16` header

The Foundation and Workspace product scope includes the shared shell, role-aware navigation, ticket workspace entry points, and the frontend-only Upload Manager and Download Manager. The two managers may represent local selection, queue state, progress, completion, cancellation, and client-side validation, but they do not upload to or download from a backend in this scope.

Every data-bearing screen and async interaction must have:

- A stable loading state that preserves the final layout footprint and prevents layout shifts.
- An explicit empty state that explains why no records are visible and offers a safe next action when one exists.
- A recoverable error state with plain-language context and retry behavior where retry is safe.
- Disabled and in-progress feedback for submitted or unavailable controls so duplicate actions are prevented.

Keyboard focus, readable contrast, semantic controls, and reduced-motion preferences are required. Responsive layouts must remain usable on supported viewport widths without hiding critical actions.

## Ticket ingestion and processing architecture

Gmail is the inbound email source. Google Pub/Sub delivers mailbox event notifications to the application boundary. The receiver validates the request, records an idempotent ingestion request, and enqueues durable work in BullMQ. BullMQ uses Redis for queue state. A separate worker fetches and normalizes the Gmail message, persists ticket and message records in PostgreSQL, and coordinates attachment handling.

The processing path is:

1. Gmail emits a mailbox-change notification through Google Pub/Sub.
2. The authenticated ingestion endpoint validates the notification and derives an idempotency key.
3. The endpoint acknowledges accepted work only after the durable queue handoff succeeds.
4. A BullMQ worker fetches the source message using least-privilege Google credentials.
5. The worker normalizes the email into existing ticket and message contracts and writes it transactionally to PostgreSQL.
6. Attachments are streamed to quarantine storage, scanned by ClamAV, and moved to an approved MinIO location only after a clean result.
7. Processing failures retain retry metadata and are observable without exposing message bodies, credentials, session values, or attachment content in logs.

Duplicate Pub/Sub delivery and worker retries are expected. Database uniqueness and idempotency controls must prevent duplicate tickets, messages, and attachments. Queue payloads contain identifiers and minimum routing metadata, not unnecessary customer content.

## Attachments

MinIO is the S3-compatible attachment store. New email attachments are quarantined until ClamAV reports them clean. Infected, suspicious, unscannable, oversized, or unsupported files are not exposed for download and receive an auditable terminal or review state. Object names are generated server-side; original filenames are retained only as sanitized metadata. Download access requires an authenticated, authorized server decision and short-lived access rather than public buckets.

## Advisory AI

Ollama provides optional, advisory assistance such as summaries or draft suggestions. AI output never sends a reply, changes a ticket, assigns a user, or overrides policy without an explicit authorized human action. The UI identifies generated content, allows editing or rejection, and remains fully usable when Ollama is unavailable. Inputs are minimized to the content required for the advisory task, and sensitive data is not written to model or application logs.

## Contracts and compatibility

API response shapes, role values, queue payloads, database schema, object metadata, and worker state transitions are contract-bound. Changes are additive and non-breaking by default. Existing fields do not change meaning or type, and consumers are not forced to adopt new fields immediately. A necessary breaking change requires a versioned transition, compatibility window, data migration, rollback plan, and coordinated deployment of producers and consumers.

Database migrations are forward-reviewed and explicit. Queue changes must tolerate mixed application and worker versions during rollout. Error responses use stable machine-readable codes with safe user-facing messages and never disclose secrets or internal stack details.

## Security constraints

- Secrets, tokens, passwords, customer message bodies, and signed object URLs are never logged or committed.
- Local example values are documented as local-development-only and are not production credentials.
- Authentication, role checks, row-level access decisions, and attachment authorization are never weakened to bypass an implementation problem.
- Public ingress through Cloudflare Tunnel reaches only intended application endpoints; PostgreSQL, Redis, MinIO administration, ClamAV, and Ollama remain private to the deployment network.
- Gmail, Google Pub/Sub, MinIO, database, and tunnel credentials use least privilege and are supplied through the deployment environment.
- External input is validated at trust boundaries. Email HTML is sanitized before rendering, filenames are sanitized, and attachment scans complete before files become available.
- Security-relevant actions and failures are auditable without recording confidential payloads.

## Deployment

Production is hosted on the TUUO office server. The Next.js application and its supporting services run on a private container network. Cloudflare Tunnel provides the approved external ingress and TLS edge without opening direct inbound ports to internal services. Persistent PostgreSQL, Redis, MinIO, and Ollama data uses managed host volumes with backup and recovery procedures. ClamAV signature updates and service health are monitored.

The development composition mirrors service boundaries for PostgreSQL, Redis, MinIO, ClamAV, and Ollama. Its documented defaults are for an isolated local machine only. Production values must come from secured environment configuration and must not reuse local defaults.

## Quality gates

Each change must pass formatting and lint policy, strict TypeScript checking, unit tests, applicable integration and end-to-end tests, a production build, and the project release check. The root route is covered by a regression test asserting redirection to `/login`. Later features add tests at the narrowest reliable layer and preserve loading, empty, error, disabled, authorization, and contract behavior.

## Explicit exclusions from the foundation implementation

The foundation slice recorded here did not implement employee authentication, session storage, database models, Gmail or Pub/Sub connectivity, BullMQ workers, attachment processing, Ollama calls, the full Figma admin shell, or backend transfer APIs. Those boundaries were documented so later work could implement them without changing the approved architecture.

## Implementation status (2026-09-01)

Later tasks in this repository now include Auth.js credentials and sessions, Prisma user/ticket/mail models, the role-aware TUUO shell (header identity chip: `UserAvatar` with optional uploaded photo, `name`, designation, employeeId; header left slot is compact kicker + 15px page title from `lib/shell/page-title.ts`, replacing the old breadcrumb and in-page 20–22px title; `PageHeader` registers that title and renders a slim actions-only row; decorative subtitles are not shown; pages without `PageHeader` fall back to the path; on ticket detail the header left slot is the session tab strip (`TicketWorkspaceTabs`; `h1` is `#number` via `TicketHeaderTabBridge`); route loading skeletons do not reserve an in-page title block; header global search via `/api/global-search`; desktop sidebar icon-rail collapse with localStorage preference and portaled hover/focus names; nested items open a flyout of child links; phone overlay drawer unchanged; sidebar account menu: Sign out, dark/light appearance, SOP), Support Desk as the only email workspace, now a Zendesk-style desk dashboard (mailbox facets, Work vs Noise, shift-operations strip, Open/Pending/Solved counters, attention chips, status-grouped table with bulk editing, updates rail, `Ticket.workstream` scoping, Take for both roles and Release — see [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md)), Ticket Views at `/workspace/tickets` (`Ticket.tags`, `TicketView`, prebuilt plus Admin saved views, shared bulk bar with Views-only tag add/remove — see [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md); flush two-pane chrome — see [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md)), ticket detail as the Zendesk-style three-pane workspace (`ticket-detail-workspace.tsx`; Closed is final; 4-day Solved → Closed worker — see [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md); flush three-pane chrome with session tabs in the TUUO header — see [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md); tab strip — see [2026-08-31-zendesk-ticket-tabs-design.md](./2026-08-31-zendesk-ticket-tabs-design.md); inbox-style center thread — see [2026-08-31-ticket-conversation-inbox-design.md](./2026-08-31-ticket-conversation-inbox-design.md)), classify/extract, optional `clientId` match, Assignment kanban (`/workspace/assignment`; Admin Queue → Busy/On Break), Present-gated **Online / Busy / On Break** (`AvailabilityInterval`) plus blue **Idle** presence, `POST /api/webhooks/gmail`, dual Gmail OAuth/`users.watch` when env tokens are set, an in-process worker that polls due `QUEUED` `EmailEvent` rows (even when BullMQ is enabled), capped ingest retry and expired-cursor reconciliation, the attachment pipeline (MinIO/ClamAV when env is set; otherwise local file store in dev), advisory Ollama calls, the Admin Team module (directory, member profile polish, user management, own profile photo upload), Roster / Leave / Attendance, Admin Overtime, Admin company holidays, Admin Sunday weekly-holiday toggle, Admin next-week CSV import, Internal Messages workspace, Clients, SOP library, Admin analytics, in-app notifications (header bell), shift handover, and `/api/health` dependency checks.

Still missing or partial relative to the approved architecture above:

- Durable BullMQ/Redis queues are **partial**: `REDIS_URL` selects BullMQ; local without Redis stays in-memory. The worker still polls the durable `EmailEvent` table so a lost enqueue cannot strand mail.
- MinIO and ClamAV adapters are **partial**: they activate when their env vars are set; otherwise local file store (dev) or in-memory antivirus fallbacks apply. Production without MinIO refuses uploads.
- Backend transfer APIs (Upload/Download Manager is local-only)
- RLS on employee-owned records (`withDatabaseIdentity()` is prepared only)
- `/payroll` remains an empty Admin placeholder
- CS Executive `/profile` has read-only fields (not the Team directory); the one mutation is own-photo upload (`canManageAvatar`). There is no executive profile-edit-request flow
- Support Desk Shift Play is **implemented** ([2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md)). `/workspace/support-desk` is the next-work stack (`loadDeskPlay`, Claim / My Tickets). The 08-26 grouped dashboard is shipped history.
- `Ticket.workstream` is written from the landing mailbox (`workstreamForMailbox`): support mail is `CLIENT_SUPPORT`, cs.datadesh / portal mail is `ORDER_DESK`. Both `/workspace/support-desk` and Ticket Views still pin `CLIENT_SUPPORT`, so order-desk tickets stay off those boards. The `cs.datadesh` order intake hub is still to be built — do not invent that UI here.
- Team member profile view polish is shipped ([2026-08-17-team-profile-view-polish-design.md](./2026-08-17-team-profile-view-polish-design.md))
- Attendance clock-in is shipped ([2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md)); rostered people start Absent until Present
- Internal Messages workspace UI is shipped ([2026-08-22-internal-messages-design.md](./2026-08-22-internal-messages-design.md))
- Standing next-week roster plan is shipped ([2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md))
- Analytics, notifications, and SOP are shipped (not coming-later shells). The in-app Notice board was removed (`DROP TABLE "Notice"` in `20260831200000_drop_notices`; leftover `/notice` URLs still hit `proxy.ts` and redirect as forbidden). Admin `/admin/email-events` (failed Gmail replay) remains reachable by path and is hidden from the sidebar.
- Ticket Views is shipped ([2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md)); flush Views chrome is shipped ([2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md))
- Flush Assignment chrome is shipped ([2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md)). Live Current / Next / Previous windows come from `liveShiftWindows` in `lib/roster/domain/shift-clock.ts` (same helper as roster **Now** and handover incoming); Next includes extra published types that start mid-shift, not only the base successor
- Shift handover workspace chrome is shipped ([2026-08-31-handover-workspace-chrome-design.md](./2026-08-31-handover-workspace-chrome-design.md)): flush `/workspace/handover` (`isHandoverPath` drops main padding); executives Outgoing / Incoming chips, compose+sent and incoming list+detail, sticky footer Send / Accept / Decline / Cancel; Admin today's-batches table with a collapsible ticket dropdown (`TicketChromeRow`); Cancel stuck handover follows the selected PENDING row. Domain stays [2026-08-23-shift-ticket-handover-design.md](./2026-08-23-shift-ticket-handover-design.md)
- Ticket detail workspace is shipped ([2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md)); Closed is final with follow-up tickets; 4-day Solved auto-close never sends Gmail. Detail chrome (flush panes, far-right icon strip with apps Client details / AI assist / Knowledge base / Attachments / Activity (Client details drawer still stacks Interaction history), followers, Following view) is shipped ([2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md)). Session tabs sit in the TUUO header (unread poll, client then status on line 1, `#number` and subject on line 2; selected tab joins the body with Chrome scooped corners; tabs shrink like Chrome with no scrollbar; **Add** beside the last tab) ([2026-08-31-zendesk-ticket-tabs-design.md](./2026-08-31-zendesk-ticket-tabs-design.md)). Left properties: requester name/email/client (no avatar), Admin assignee dropdown (self Take / Unassigned Release / executive assign with Busy or On Break), operator Type including Internal communication (`INTERNAL_COMMUNICATION`; noise types stay ingest-only unless already set). Conversation header is subject, then a one-line meta row (`flex-nowrap overflow-hidden`, `py-2`) with Ticket ID (`Ticket.number`), truncated Thread ID (`gmailThreadId`, full id on hover), and Via mailbox, with the solid status then priority badges on the right. Lists still show only the ticket number. Conversation inbox (quote stripping, inbound Gmail plaintext, Gmail visual Pixofix signature on outbound, reserved 12rem thread row + composer `max-h-52`, Conversation CC) is shipped ([2026-08-31-ticket-conversation-inbox-design.md](./2026-08-31-ticket-conversation-inbox-design.md)). Composer Submit as is functional (`submitAsOptions`; Submit posts `changeStatusAction` without a reply; never Closed; Submit disabled when unchanged; follower-only notes omit it)
- Ticket statuses are the six values `NEW` / `OPEN` / `PENDING_CUSTOMER` / `ON_HOLD` / `RESOLVED` / `CLOSED` (UI: New / Open / Pending / On hold / Solved / Closed). There is no In progress status; migration `20260831140000_drop_ticket_in_progress` remaps leftover `IN_PROGRESS` rows to `OPEN`
- Mailbox ticket numbers are shipped ([2026-08-31-ticket-number-serials-design.md](./2026-08-31-ticket-number-serials-design.md)): support mail is `S-n` (`ticket_number_support_seq`, `CLIENT_SUPPORT`), cs.datadesh / portal mail is `D-n` (`ticket_number_datadesh_seq`, `ORDER_DESK`); ingest and follow-up set workstream via `workstreamForMailbox`; migration `20260831190000_backfill_ticket_mailbox_serials` rewrites leftover `PXC-` (and any existing numbers) in `createdAt` order per mailbox, then restarts sequences (`lib/tickets/server/ticket-number-backfill.ts` / `planMailboxTicketSerials`); follow-ups take the next number on that mailbox serial
