# TUUO CS Ops Foundation and Workspace Design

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
- Type scale: 14px body, 13px chrome/tables, 11px labels, 20–22px page titles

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

## Implementation status (2026-08-22)

Later tasks in this repository now include Auth.js credentials and sessions, Prisma user/ticket/mail models, the role-aware TUUO shell (header identity chip: initials avatar, `name`, designation, employeeId; sidebar account menu: Sign out, dark/light appearance, SOP; Sign out is no longer a standalone footer button), Support Desk as the only email workspace (mailbox facets, Work vs Noise, ticket detail notes/templates/assets/triage, classify/extract, optional `clientId` match), Assignment kanban and Ticket Management (`/workspace/assignment`, `/workspace/tickets`; Admin Queue → Busy/On Break; Online auto-assign), Present-gated **Online / Busy / On Break** (`AvailabilityInterval`), `POST /api/webhooks/gmail`, dual Gmail OAuth/`users.watch` when env tokens are set, an in-process worker that polls `QUEUED` `EmailEvent` rows and renews Gmail watch, the attachment pipeline interfaces, advisory Ollama calls (recent thread text, skip noise), the Admin Team module (directory, member profile, user management), Roster / Leave / Attendance (extra shift types insert by start time among Morning / Evening / Night), Admin Overtime (`OvertimeEntry`, `/roster/overtime`; assigned rows are approved on submit, pending auto hours show on the roster until rejected), Admin company holidays (`CompanyHoliday`, create on `/leave/balances`; roster cells Closed, leave used-days skip, attendance banner; Prisma DATE keys via `storedDateKey` / Dhaka calendar day), Admin Sunday weekly-holiday toggle (`WeeklyHolidayWorkingDay`; that date becomes a working day until the holiday is turned back on), Admin next-week CSV import (`parseRosterCsv` / `importNextWeekRoster` on `/roster/current?view=next`; Import CSV dialog), Internal Messages schema and domain helpers (`Conversation*`, `lib/messages/domain`, nav/route for `/workspace/messages`), and the Clients module (`Client` + `ClientContact`, `/clients`, Admin add/edit; CSV seed skips existing internal names).

Still missing relative to the approved architecture above:

- Durable BullMQ/Redis queues (`lib/jobs/queue.ts` is in-memory; compose still runs Redis)
- MinIO and ClamAV adapters (factories are in-memory)
- Backend transfer APIs (Upload/Download Manager is local-only)
- RLS on employee-owned records
- Analytics, notice, notifications, and SOP remain unrelated coming-later shells.
- CS Executive `/profile` is a read-only own-profile view (not the Team directory)
- Team member profile view polish is approved and not shipped ([2026-08-17-team-profile-view-polish-design.md](./2026-08-17-team-profile-view-polish-design.md))
- Attendance clock-in is shipped ([2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md)); rostered people start Absent until Present
- Internal Messages workspace UI is not shipped (`/workspace/messages` is Coming later; [2026-08-22-internal-messages-design.md](./2026-08-22-internal-messages-design.md))
- Standing next-week roster plan is shipped ([2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md))
