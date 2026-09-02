# TUUO CS Ops Ticket Views default views and Noise section

Date: 2026-09-01  
Last updated: 2026-09-02  
Status: Implemented

This file is **authoritative** for Ticket Management left-rail chrome (the **Views** kicker removal), the extra **system views**, per-role rail order, and the Admin **Noise** section. Query semantics, bulk actions, Claim-first, and `canOpen` still follow [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md) and [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md) except where this file names a new system view or rail group. Workstream listing (both streams by default; Admin **Client mail** / **Portal mail**) follows [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). Flush workspace chrome still follows [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md) except the left-rail header and the Noise group.

Related: [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md), [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Goal

Keep Ticket Management as the exhaustive filtered list, with clearer rail chrome and a small set of extra default views operators asked for. Give Admin a separate **Noise** section so mail that is not work can be read and, when needed, answered — without mixing it into work views, Shift Play, or Assignment.

## Product language

- **Ticket Views** — the left-rail heading for saved work views. There is no small **Views** kicker above it.
- **New Clients** — the matched Client’s first work ticket, only while that Client account is at most 30 days old.
- **My Resolved** / **Resolved** — views whose rows are status Solved (`RESOLVED`) or **Closed**. The UI label is Resolved, not Solved. Status badges on the table still say Solved / Closed.
- **Released** — currently unassigned tickets an executive returned with a release reason. Not Admin one-click Release.
- **Noise emails** — ingest noise (`Ticket.actionable === false`). Still stored as ticket rows so Gmail threads and **Send reply** work. Not counted as work tickets. The visible **Noise** mark is a badge, not a `Ticket.tags` value.

_Avoid_: Calling unmatched-but-actionable mail Noise. Calling excluded-sender skips a View. Writing `noise` into tags. Using Solved as the view name. A **New tickets** rail view (retired slug `new-tickets`).

## Roles

| Who | Ticket Views list | Noise section |
|-----|-------------------|---------------|
| `ADMIN` | Team-wide views as listed below, plus custom views | **Noise emails** |
| `CS_EXECUTIVE` | Assignment-scoped views only (`assignmentScope: ME` or `FOLLOWING`) | Hidden. Not in the DOM. |

Executives who open `?v=` for an Admin-only slug (including `client-mail`, `portal-mail`, `resolved`, `released`, `noise-emails`) are canonicalized away to **My open**. Claim-first is unchanged: executives still cannot use Views as an Unassigned peek. **New Clients** for an executive is the same predicate restricted to tickets assigned to them. A leftover `?v=new-tickets` URL is not a listed view and canonicalizes to the role default.

Default landing stays **All open** (Admin) and **My open** (executive).

## Rail catalog

Existing system views stay. New work views are inserted in the orders below. Shared custom views sit after **My Resolved** (Admin: before the Noise section; executives: still no Noise group).

**Admin Ticket Views order**

1. All open  
2. Unassigned  
3. Client mail  
4. Portal mail  
5. New Clients  
6. Resolved  
7. Released  
8. My open  
9. My pending customer  
10. My Resolved  
11. Custom views (existing Manage list, current position sort)

Then a divider and a second group headed **Noise**, with one row **Noise emails**.

**Executive Ticket Views order**

1. My open  
2. My pending customer  
3. Following  
4. New Clients  
5. My Resolved  

No Noise group. No All open, Unassigned, Resolved, or Released.

## Chrome

Left-rail header: drop `ui-kicker` **Views**. Keep **Ticket Views** (`h2`) on the same row as Admin **Manage**, vertically centered (`items-center`, no extra title margin). Executives: title only.

Ticket Views rows keep name + count, selected inset accent, hover fill, description as `title` only.

Noise group: `border-t` (or equivalent) after the last Ticket Views row, compact **Noise** heading, then the **Noise emails** row using the same name + count treatment. Selecting it loads the table like any other view (`?v=noise-emails`).

## Predicates

Every view lists both workstreams unless it names one (`client-mail` / `portal-mail`). Work views stay `work: WORK_ONLY`. Clocks are rolling from `now` (30 days = 30 × 24 hours for **New Clients**). `createdWithinHours` remains an engine helper and is not used by a listed view. URL overrides may narrow, never broaden.

| Slug | Name | Visible to | Conditions |
|------|------|------------|------------|
| `all-open` | All open | Admin | Unchanged. Live statuses, team-wide, work. Both workstreams. |
| `unassigned` | Unassigned | Admin | Unchanged. Live, unassigned, work. Both workstreams. |
| `client-mail` | Client mail | Admin | Live work, team-wide, `CLIENT_SUPPORT`. |
| `portal-mail` | Portal mail | Admin | Live work, team-wide, `ORDER_DESK`. |
| `new-clients` | New Clients | Both | Work. `clientId` set. `Client.createdAt >= now - 30 days`. This ticket is the Client’s earliest **work** ticket (`createdAt` ascending, `id` ascending tie-break; `listFirstWorkTicketIdsSince`). Unmatched mail (`clientId` null) never matches. A first-row noise ticket does not occupy this slot. Executive: `assignmentScope: ME`. Admin: `ALL`. |
| `resolved` | Resolved | Admin | Work. Statuses `RESOLVED` and `CLOSED`. Team-wide. |
| `released` | Released | Admin | Work. Live statuses. `assignment` null. At least one `TicketRelease` row. Leaves the view on Claim. Admin Release writes no `TicketRelease`, so those tickets stay on **Unassigned**. |
| `my-open` | My open | Both | Unchanged. |
| `my-pending` | My pending customer | Both | Unchanged. |
| `my-resolved` | My Resolved | Both | Work. Statuses `RESOLVED` and `CLOSED`. `assignmentScope: ME`. |
| `following` | Following | Executive | Unchanged. |
| `noise-emails` | Noise emails | Admin | `work: NOISE_ONLY` (`actionable: false`). Team-wide. All statuses. `railGroup: NOISE`. |

A follow-up ticket is never the Client’s first work ticket (an earlier parent exists). A second work ticket for the same Client drops **New Clients**. After 30 days from `Client.createdAt`, the first work ticket leaves **New Clients** even if it is still live.

## Noise handling

Noise mail is already a ticket row (`actionable: false`) so Gmail thread identity, ticket numbers, detail, notes, and **Send reply** stay one path. It is not a second mailbox and not excluded-sender skips (`InboundEmailSkippedError` never creates a row).

Noise is **not** “no Client on file.” An unmatched address that classifies as work stays on **Unassigned**, not Noise.

Admin opens `/workspace/tickets/[ticketId]` from the Noise table. List and detail show a **Noise** badge. Admin may read, add notes, **Send reply**, close, or set Queue to **Work** (existing triage) when ingest was wrong. Promoting Noise → Work is how a mistaken bounce becomes a work ticket. Human-only client email is unchanged: outbound only via **Send reply**.

AI assist still skips noise. Assignment still rejects noise as queued work. Shift Play and work views stay Work only. Executives do not get a Noise peek.

## Engine

Keep system views as code constants in `lib/tickets/domain/views.ts`. Extend `TicketViewConditions`, `TicketViewFilter`, `TicketListFilter`, and `buildTicketListWhere` with:

- `createdWithinHours` — `createdAt >= now - N hours` (engine helper; no listed view uses it after **New tickets** retired)
- `firstTicketClientDays` — matched Client created within N days **and** this row is that Client’s first work ticket (`listFirstWorkTicketIdsSince`)
- `releasedUnassigned` — no assignee and `releases: { some: {} }`

Do not add Ticket columns or a parallel noise table. Do not expose the new condition fields on Manage custom-view forms in this slice. `parsePersistedTicketViewConditions` must strip unknown keys on read as today.

`listTicketViews` / `listTicketViewsWithCounts` order by a per-role rail position, not a single shared array order. Noise is omitted from the Ticket Views group (`railGroup: "NOISE"`) and rendered in the second section. Rail counts remain base-view counts. Pagination and the table total remain the effective filter.

Reserved slugs: `client-mail`, `portal-mail`, `new-clients`, `new-tickets` (retired; not a listed view), `resolved`, `released`, `my-resolved`, `noise-emails` (plus existing system slugs).

## UI details

- Center toolbar still shows the active view name and `{n} total`.
- Noise table uses the same Views columns plus a **Noise** badge on each row. Work views never include noise rows, so they do not need that badge. Detail conversation chrome already distinguishes Work queue vs Noise; keep that and show the same badge so the mark is obvious when opened from this section.
- Empty Noise table: existing empty table copy is enough (“No tickets in this view” or current equivalent). The Noise row still renders with count `0`.
- Loading / error boundaries stay the `(views)` group. No new route.

## Tests

- Unit: new condition parsing; first-ticket + 30-day client predicate; `createdWithinHours` helper; released-unassigned; reserved slugs including retired `new-tickets`; Admin vs executive rail order; Noise not in the Ticket Views group; kicker absent / Ticket Views title present.
- Integration: each remaining extra view includes and excludes the intended tickets; executive **New Clients** / **My Resolved** are assignment-scoped; Admin-only slugs denied/canonicalized for executives; `new-tickets` is not listed; Noise rows absent from work views and present in `noise-emails`; Claim removes a row from **Released**.
- E2E: Admin rail order including Noise section after custom views; Admin and executive rails omit **New tickets**; executive has no Noise section and no **Views** kicker; opening a Noise row reaches ticket detail with a Noise mark.

`pnpm release:check`.

## Out of scope

Excluded-sender skips. A workstream field on Manage. Personal views. Reordering prebuilt views in Manage. Exposing the new predicates on custom-view create/edit. Changing ingest/classify. Changing `assertTicketAccess`. A separate noise mailbox or detail page. Writing `noise` into `Ticket.tags`.
