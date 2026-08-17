# TUUO CS Ops Team Profile View Polish

Date: 2026-08-17  
Last updated: 2026-08-17  
Status: Approved (not implemented)

Related: [2026-08-16-team-module-design.md](./2026-08-16-team-module-design.md).

This spec is a view-mode polish of Admin `/team/profile/[employeeId]`. It does not add fields, metrics, photos, Security Settings, or CS Executive `/profile`.

## Goal

Make the member profile look complete when optional data is missing, without inventing values. Keep the current two-column layout.

## Roles and access

Unchanged. `ADMIN` only. Server actions still call `requireRole(["ADMIN"])`.

## View-mode empty states

Every field stays visible. Do not hide empty rows.

| Surface | When empty | Copy |
|---------|------------|------|
| Contact: email, phone, location | null / blank | `Not set` |
| Contact: joining date | null | `Not set` (not `Joined Not set`) |
| Personal information: department, team, direct manager, time zone, joining date | null / blank | `Not set` |
| Personal information: first name, last name, employee ID, designation, role | always present | real value |
| Performance: Tickets Resolved | always | real count (`0` is valid) |
| Performance: Avg Handle Time, CSAT Score, SLA Compliance | metrics do not exist yet | `Not available yet` |

`Not set` matches the Team directory email column (`displayContact`). Reuse that helper for optional strings. `displayJoiningDate` and `displayJoinedLabel` return `Not set` when the date is missing. Remove `displayBlank` if nothing else uses it.

Placeholder copy is muted (`text-muted`). Real values stay the default body color. Employee ID stays `font-mono` and must not use `text-accent` (it is not a link).

Edit-mode inputs stay empty when the stored value is null. Do not put `Not set` inside form fields.

## Visual density

Keep identity, contact, and permissions as three left cards. Keep personal information and performance as two right cards.

- Personal information grid: tighter pair and label-to-value spacing so filled rows are not sparse.
- Performance: four columns stay aligned. Every stat has a value line (count or `Not available yet`).
- Header: **Edit Profile** uses `ui-btn-primary`. **Back to list** stays the secondary `ui-btn`.
- Subtitle: `Personal information. Missing values can be filled in later.`
- Loading skeleton, missing-member error, and the in-page edit form stay as they are.

## Data and mutations

No Prisma, presenter payload, or server-action changes. `getTeamMember` / `getTeamProfileStats` / `updateTeamProfileAction` stay as they are.

## Tests

Update `tests/unit/team-presenters.test.ts`: missing optional profile values and missing joining date render `Not set`, not `""`. Unavailable performance copy is `Not available yet`.

No new e2e unless an existing assertion looks for a blank profile field.

`pnpm release:check` must pass after implementation.

## Out of scope

- New profile fields or fake CSAT / handle-time / SLA data
- Hiding empty rows
- Edit-form layout changes, User Management, directory table
- Profile photos, 2FA, CS Executive `/profile`
