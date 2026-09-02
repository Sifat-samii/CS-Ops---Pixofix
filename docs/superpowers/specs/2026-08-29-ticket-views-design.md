# TUUO CS Ops Ticket Views Design

Date: 2026-08-29
Last updated: 2026-09-02
Status: Approved, shipped (page 2 of the Zendesk-style workspace rework). Extra default views and the Admin Noise section: [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md). Portal mail and Admin Client mail / Portal mail: [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md).

Related: [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (Support Desk page), [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md) (Views Claim/Release Admin-only), [2026-09-01-ticket-views-manager-ux-design.md](./2026-09-01-ticket-views-manager-ux-design.md) (Admin Manage create/edit form), [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md) (shipped history), [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Goal

Rework `/workspace/tickets` (nav label stays **Ticket Management**) into a Zendesk-style **Views** workspace: a left rail of prebuilt plus Admin-created saved views with live counts, a sortable multi-column table with bulk editing, and `Ticket.tags` as a view condition and bulk action (not a table column).

Support Desk Shift Play is the triage surface ("what do I do now?"). Views is the exhaustive filtered list. Ticket detail stays `/workspace/tickets/[ticketId]`.

## Scope of this slice

Shipped:

- `Ticket.tags` (`String[]`, GIN index) and the `TicketView` model
- System views in code, Admin-created shared views in the database
- Role-safe listing, counts, offset pagination, and Admin CRUD
- Dedicated Views route with isolated loading/error boundaries
- Shared bulk bar; Views opts into tag add/remove; Support Desk Shift Play has no bulk bar
- Hard `CLIENT_SUPPORT` scoping on every Views query (superseded: both workstreams; see portal-mail spec)

Not in this slice: personal per-user views, Admin reordering of prebuilt views, SLA-breach as a view condition. Ticket-detail tag editing is specified in [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md).

## Workstream

Existing views omit `workstream` and list both streams. Admin **Client mail** / **Portal mail** pin `CLIENT_SUPPORT` / `ORDER_DESK`. Saved JSON may include optional `workstream`; Manage does not expose that field. URL parameters cannot choose a workstream. Authoritative: [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md).

## Roles

Authorization stays server-side. Hiding a view is not access.

| Who | What they see |
|-----|----------------|
| `ADMIN` | System views **All open**, **Unassigned**, **Client mail**, **Portal mail**, **New Clients**, **Resolved**, **Released**, **My open**, **My pending customer**, **My Resolved**, plus shared custom views, plus a separate **Noise emails** section |
| `CS_EXECUTIVE` | Assignment-scoped **My open**, **My pending customer**, **Following**, **New Clients**, **My Resolved**, plus non-`adminOnly` custom views whose conditions stay `assignmentScope: "ME"` or `"FOLLOWING"` and do not target another person |

Executives cannot use Views as an Unassigned peek. That Claim-first peek stays on Support Desk Shift Play. An executive who requests `?v=all-open` or a custom view with `unassigned` / `anyone` / another user is denied or canonicalized away; `assertTicketAccess` still gates detail.

Both roles may still **Claim** and **Release** from Support Desk. On Views, **Claim** and **Release** in the bulk bar are **Admin only**; `bulkTicketAction` take/release throws for executives. Admin assign remains `requireRole(["ADMIN"])`. Tag mutations go through `assertTicketAccess`. Code still uses `takeTicket`. See [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md).

## Data loading

`lib/tickets/server/view-service.ts`:

- `listTicketViews` / `listTicketViewsWithCounts` merge system views with DB views. Order is per-role Ticket Views, then custom views, then Admin Noise (`railGroup: NOISE`). Rail counts are **base-view** counts (saved conditions only). Custom views are capped so total fan-out stays at 40. Catalog and predicates: [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md).
- `listTicketsForView` uses offset pagination (`page` / `pageSize` ≤ 50) and returns `{ rows, total, page, pageCount }`. Table **total** is the effective filter (saved conditions AND URL overrides). `listTicketsForUser` and its cursor mode stay for leftover `SupportDeskView` / `loadDeskDashboard`; Shift Play uses `loadDeskPlay`.
- `createTicketView` / `updateTicketView` / `deleteTicketView` / `reorderTicketViews` require Admin. Creates run in one transaction with a table lock plus unique-slug handling. System slugs are reserved.

`buildTicketListWhere` stays the single predicate. Extra assignee filters go inside `AND` and never overwrite executive role scope. `includeNoise: true` omits the actionable predicate so Work + Noise is not silently converted to Work only.

## Views engine

`lib/tickets/domain/views.ts`:

- Conditions are strict Zod on write (`parseTicketViewConditions`) and strip unknown keys on persisted read (`parsePersistedTicketViewConditions`).
- Write validation rejects `needsFirstResponse: true` with no live status, and `needsFirstResponse` combined with `NOISE_ONLY`.
- **Needs first response** is actionable work in `NEW` / `OPEN` / `PENDING_CUSTOMER` / `ON_HOLD` with `firstRespondedAt` null — the same live set the dashboard chip uses.
- URL overrides may **narrow**, never broaden. A `WORK_ONLY` base view ignores a Noise override.
- Extra system-view keys: `createdWithinHours` (engine helper; not a listed view), `firstTicketClientDays` (materialized to first work ticket ids via `listFirstWorkTicketIdsSince`), `releasedUnassigned`. Manage forms do not expose them.
- Sort options: Newest, Oldest, Last activity (`updatedAt`), First response due, Priority high to low. Every sort ends with an `id` tiebreak. The Last activity **column** still shows derived `lastActivityAt`. The Requested column shows `createdAt` in `Asia/Dhaka`.

System views are code constants, not seed rows. They can express "current user" without storing a user id.

## Tags

`lib/tickets/domain/tags.ts` normalizes comma-separated input: trim, lower-case, de-dupe, max 20 tags, max 32 characters, plain-sentence errors.

This slice writes tags from Views bulk add/remove (and the service `mutateTicketTags`). Ticket detail tag editing is specified in [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md).

## Route and UI

`app/(protected)/workspace/tickets/(views)/page.tsx` — the `(views)` group scopes `loading.tsx` and `error.tsx` so ticket detail keeps `[ticketId]/loading.tsx`.

Query params: `v` (view slug; `view` remains ownership scope elsewhere), `page`, `sort`, `q`, `status`, `mailbox`, `work`, `priority`, `tag`. Invalid values canonicalize. Filter/sort/view changes reset `page`. Out-of-range pages clamp to the last real page when tickets exist. URL filters submit through a server GET form (`ticket-views-filters.tsx`, `aria-label="Filter this view"`); `workToParam` in `(views)/query.ts` maps `WORK_ONLY` / `NOISE_ONLY` / `BOTH` to `work` / `noise` / `both`.

Nav label stays **Ticket Management**. The sidebar uses a folder icon. The page is a flush viewport-capped workspace (`ticket-views-shell.tsx`); see [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md). Admin **Manage** opens a right-rail drawer (`id="ticket-views-manager"`, `xl:w-[28rem]`); system views are read-only. Create derives the slug from the name; see [2026-09-01-ticket-views-manager-ux-design.md](./2026-09-01-ticket-views-manager-ux-design.md).

Table (`TicketTable variant="views"`): selection, Ticket, Subject / Requester, Client (link when matched), Status, Priority, Assignee, Requested (`createdAt` in `Asia/Dhaka`), Last activity, SLA. Status uses solid `TicketChromeBadge`. Priority uses an outlined pill (`ViewsPriorityBadge`) so it does not match status. SLA uses the same outlined family (`ViewsSlaBadge`). Noise rows also show a **Noise** badge. No Tags or Followers columns; bulk still adds/removes tags. `canOpen` mirrors `assertTicketAccess`. No Take column on Views.

Shared `TicketBulkBar` is Views-only now (`role="region"`, `aria-label="Bulk actions"`, per-ticket failures, result stays after selection clears). Views sets `showTagControls`. Shift Play has no bulk bar.

## Deliberate exclusions

- **No SLA-breach view condition.** `evaluateSla` accounts for paused time, which SQL cannot reproduce, so a breach condition would make counts and pagination wrong. Shift Play ranks overdue first; Admin floor shows a hot-queue count; notifications still fire. It is not a desk chip.
- Personal views and hiding/reordering prebuilt system views.
- Ticket-detail tag editing.

## Testing

- Unit: `tests/unit/ticket-tags.test.ts`, `ticket-view-conditions.test.ts`, `ticket-view-sort.test.ts`, `ticket-view-slug.test.ts`, `ticket-view-actions.test.ts`, `ticket-views-query.test.ts`, `ticket-views-manager-order.test.ts`, `workspace-shell-layout.test.ts` (flush Views chrome, 28rem manager)
- Integration: `tests/integration/ticket-views.test.ts`, `ticket-bulk-actions.test.ts` (tag add/remove, succeeded-only detail revalidation)
- E2E: `tests/e2e/ticket-views.spec.ts`
- `pnpm release:check`
