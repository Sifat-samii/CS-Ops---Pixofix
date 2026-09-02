# TUUO CS Ops Ticket Views Manager UX Design

Date: 2026-09-01
Last updated: 2026-09-02
Status: Approved, shipped

Related: [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md) (views engine — still authoritative for data), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md) (workspace chrome; this file is authoritative for the Admin Manage drawer create/edit form), [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md) (left-rail catalog and Noise group), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (workstream listing; Manage has no workstream field).

## Goal

Make Admin **Manage custom views** fit and read as an operator tool: a 28rem drawer, no overlapping checkboxes, no slug field, human labels, chip tags, and a Create action that stays on screen.

Saved-view contracts do not change: Admin-only CRUD, conditions JSON, reserved system slugs, executive visibility rules. Workstream listing follows [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (omit = both streams; Manage has no workstream field).

## Layout

The open Manage aside is `xl:w-[28rem]` including the `w-10` icon rail (form ~25.5rem). Phone stays full-width stacked. `#ticket-views-manager`, closed-by-default, and drawer open/closed `sessionStorage` (`TICKET_VIEWS_MANAGE_DRAWER_KEY`) stay as in the chrome spec. The table column remains `minmax(0,1fr)` (tight at 1280px with the sidebar expanded; recovers at 1440px+).

The drawer body is a split column:

- **Create** fills every remaining pixel above the bottom row: fields scroll; **Only Admins can see this view** and **Create view** stay in a footer on that pane so Create is never below the fold.
- A **bottom row** of two dropdowns, **System views** and **Custom views**, stays pinned to the panel edge. Opening one expands a scrollable panel above that row (only one open at a time). Which list is open lives in `sessionStorage` key `tuuo-ticket-views-manager-list` (`system` or `custom`; absent means both closed) so a filter GET does not lose it. That key is separate from the drawer-open key. Noise-rail system views (`railGroup: NOISE`) stay off this list — they belong in the left-rail **Noise** section. Custom-view forms still do not expose `createdWithinHours`, `firstTicketClientDays`, or `releasedUnassigned`.

Custom views stay a compact list (name, count, move up/down) inside that dropdown. Opening one expands its editor; only one editor is open at a time. Delete stays on the expanded card with the existing confirm. Empty custom list: dashed “No custom views yet. Create one above.”

## Create and edit fields

- **Name** is required and full width. Slug is not a field. `slugFromViewName` derives the URL key (lower-case, hyphens, letters and numbers). A muted line under the name shows `URL: vip-followups`. Duplicate: “A view with this name already exists. Try a different one.” Reserved: “This name is reserved for a system view.” Names that slugify to empty: “Use letters or numbers in the view name.” Duplicate copy must not use screaming `URL` — `actionErrorMessage` would mask it.
- **Description** optional. Placeholder: “What this view is for.”
- **Sort** unchanged.
- **Include** (stored `work`): Work tickets / Noise only / Work and noise. Hint: noise is system mail and out-of-office; most views stay on work tickets.
- **Whose tickets** (stored `assignmentScope`): Anyone / Unassigned / Mine. Hint: executives can only use Mine, or views marked Admin-only. **Assigned to** hides when Whose tickets is Unassigned.
- Status uses `statusLabel`. Priority uses `priorityLabel`. Categories keep `categoryLabel`. Empty checkbox groups mean any; each group says “Leave unchecked to include all.” Mailboxes are always one column, truncated, full address on hover. Status and priority may stay two columns.
- **Due within (hours)** 1–168. Hint: first-response due in this many hours; leave blank for any.
- **Needs first response**: “Only tickets that have not had a first reply.” Existing validation still rejects noise-only.
- Tags: stacked chip fields **Any of these tags** and **All of these tags**. Enter or comma adds a chip; × removes it. Same `parseTicketTags` rules. Form still posts `tagsAny` / `tagsAll`.
- **Admin only** label: “Only Admins can see this view.”

Edit uses the same fields except slug (unchanged after create). Save / delete pending labels and `aria-live` stay next to those actions.

## Testing

- Unit: `slugFromViewName`; create action derives slug from name and ignores a posted slug; drawer `xl:w-[28rem]`; manager uses `statusLabel` / `priorityLabel`, has no slug textbox, and has **System views** / **Custom views** dropdowns.
- E2E: fill Name only; open the **Custom views** dropdown to Save / Delete / Move; duplicate uses a name that collides on the derived URL; executives have no `#ticket-views-manager`.

## Out of scope

Personal views, SLA-breach conditions, a workstream field on Manage, reordering system views, tag catalog typeahead, changing condition JSON or role rules, a modal overlay.
