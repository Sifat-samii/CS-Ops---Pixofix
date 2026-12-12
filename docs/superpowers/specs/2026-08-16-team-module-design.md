# TUUO CS Ops Team Module Design

Date: 2026-08-16  
Last updated: 2026-11-02  
Status: Implemented (directory, member profile, user management, executive profile-edit request)  
Figma Make reference: `x8pDw9mNuPxwLMCwKIhX0D` (Admin Employee group: Profile + User Management)

This spec is the contract for the Admin Team module. It does not cover Roster, Leave, or Attendance (see [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md)), or Analytics, Clients, Notice, Notifications, or SOP. CS Executive `/profile` is a separate self view whose fields are read-only (own-photo upload is the one mutation).

## Implementation status (2026-08-26)

Shipped: Admin-only `/team` routes and nested nav, optional `User.email` / `User.phone`, directory / member profile / user-management screens, server actions, legacy `/employee` redirects, and the unit / integration / e2e coverage listed below.

Member profile follows the Figma Make layout (avatar, contact, permissions, personal information, performance summary). View-mode polish is shipped ([2026-08-17-team-profile-view-polish-design.md](./2026-08-17-team-profile-view-polish-design.md)): optional fields render `Not set`; missing metrics render `Not available yet`. Security Settings is not shown. Optional profile extras: `department`, `teamLabel`, `managerName`, `timeZone`, `location`. First/last name are edited on the profile and stored as `User.name`. Performance shows a real resolved-ticket count; handle time, CSAT, and SLA stay `Not available yet`. The directory email column already shows `Not set`. User Management lists active session count and last active time from `UserSession`.

Profile photos: `User.avatarKey` is served from `/api/profile-picture`. An Admin can upload their own photo on Team profile when viewing themselves. CS Executive `/profile` also shows own-photo upload (`canManageAvatar`).

Not in the original slice: CSV extra columns, user delete, 2FA, RLS. CS Executive `/profile` reuses `TeamProfileView` (`canManage={false}`) so every profile field stays read-only until an Admin approves a request; it is not the Team directory. Own-photo upload / remove (`canManageAvatar`) takes the user id from the session and never from the form.

Later work (2026-11-02): executives can request field edits (`requestOwnProfileEdit` / `requestOwnProfileEditAction`). Admin reviews pending rows on Team profile (`ProfileEditRequestReview` / `reviewProfileEditRequest`). `updateOwnProfile` refuses save unless a `ProfileEditRequest` for that user is `APPROVED`. The Prisma model is `ProfileEditRequest`. Covered by `tests/integration/profile-edit-request.test.ts`.

## Goal

Replace the Admin **Employee** coming-later shell with a live **Team** module so an Admin can browse every person, open that person’s profile, and administer accounts (create, role, password reset, enable/disable) without leaving the existing Auth.js + Prisma `User` model.

## Roles and access

- `ADMIN` is the only role that may load Team routes or run Team mutations.
- `CS_EXECUTIVE` hitting any `/team` or legacy `/employee` path is redirected to `/workspace/support-desk?notice=forbidden` by the existing proxy + `userCanAccessPath` path. Server actions still call `requireRole(["ADMIN"])`.
- Hiding Team links in the executive sidebar is not authorization.
- CS Executive `/profile` shows the signed-in person only, with read-only fields; the sole permitted mutation is their own profile photo (`requireUser()` plus a session-scoped user id). Team routes stay Admin-only. Team server actions still call `requireRole(["ADMIN"])`.

## Routes

| Path | Screen |
|------|--------|
| `/team` | Redirect to `/team/profile` |
| `/team/profile` | Split directory + profile (`team-profile-workspace.tsx`); `?member=` selects the person |
| `/team/profile/[employeeId]` | Redirects to `/team/profile?member=` (`employeeId` is the login identifier, not the cuid) |
| `/team/user-management` | Account admin |

Legacy redirects live in `next.config.ts` (preserve bookmarks):

| From | To |
|------|----|
| `/employee` | `/team/profile` |
| `/employee/profile` | `/team/profile` |
| `/employee/user-management` | `/team/user-management` |
| `/employee/profile/:employeeId` | `/team/profile/:employeeId` |

`proxy.ts` matcher must include `/team` and `/team/:path*`. `requiredRolesForPath` treats `/team` and every `/team/...` path as Admin-only. After the redirects, `/employee` is no longer a rendered page; drop `employee` from the coming-later section map.

## Navigation

Admin sidebar: keep the **Operations** group. Replace the single **Employee** item with a nested **Team** item that has two children:

- Profile → `/team/profile` (active also when the path starts with `/team/profile/`)
- User Management → `/team/user-management`

Executive sidebar is unchanged (no Team). Extend `NavigationItem` only as far as nested children require; do not rebuild the whole shell.

## Data model

One Prisma `User` row remains the person record used for login. Additive fields only:

- `email String?` — optional; unique when set. Store blank as `null`. Persist normalized lowercase trimmed values.
- `phone String?` — optional; not unique. Store blank as `null`. Trim; maximum 32 characters.
- `department`, `teamLabel`, `managerName`, `timeZone`, `location` — optional free text (max 128). Store blank as `null`. Shown on the Figma profile; Admin can fill them later.

Unchanged fields and meanings:

- `employeeId` — unique login identifier, digits only (`^\d{1,32}$`), immutable after create
- `name`, `designation`, `role` (`ADMIN` \| `CS_EXECUTIVE`)
- `joiningDate` — optional date
- `accountStatus` — `PENDING_ACTIVATION` \| `ACTIVE` \| `DISABLED`
- `mustChangePassword`

CSV import (`pnpm db:import-employees`) keeps its current header and does not require email, phone, or the optional profile extras. Imported rows leave those columns `null`.

No `TeamMember` table. No delete of `User` rows. No public REST API for Team.

## Screen contracts

Visual language stays the existing dark shell (background `#070A12`, surface `#0B101B`, card `#101624`, accent `#3B82F6`, supporting cyan `#38BDF8`, Inter). Reuse card/table/button patterns from ticket screens, not the Figma prototype’s inline styles.

Every Team screen has a loading state that preserves layout, an empty state, a recoverable error state, and disabled/in-progress controls.

### Team / Profile (list)

- Columns: name, employee ID, designation, role, account status, email (or the text `Not set`).
- Sort: `ADMIN` first, then `CS_EXECUTIVE`, then name, then employee ID.
- Includes `PENDING_ACTIVATION`, `ACTIVE`, and `DISABLED` people.
- Search query `q` filters by name (case-insensitive contains) or employee ID (normalized digits; contains).
- Empty (no users at all): “No team members yet” with a link to `/team/user-management`.
- Empty search: “No team members match this search.”
- Row select sets `?member=` on `/team/profile` (split workspace). `/team/profile/[employeeId]` redirects there.

### Team / Profile / [employeeId]

- Figma Make layout: page title Profile in the sticky shell header, Edit Profile as a header action, two-column avatar/contact/permissions plus personal information and performance summary. No Security Settings section.
- Header actions: back to the directory; Edit Profile toggles an in-page form. Those sit in the slim right-aligned `PageHeader` actions row (no in-page title block).
- Avatar: initials, name, designation, account status.
- Contact: email, phone, location, joining date. Blank when unset.
- Permissions: derived from `ADMIN` / `CS_EXECUTIVE`, not stored or invented module access.
- Personal information: first name, last name, employee ID, designation, department, role, team, direct manager, time zone, joining date. Employee ID and role are read-only. Other blanks can be filled later.
- Performance: resolved ticket count from assigned tickets. Avg handle time, CSAT, and SLA compliance stay blank.
- Save/Cancel. Save is disabled while submitting. Validation errors stay on the form.
- Unknown `employeeId`: error state and a control back to `/team/profile`.

### Team / User Management

- Columns: name, employee ID, role, account status, active sessions, last active, last updated (`User.updatedAt`).
- Sort: same as the Profile directory (`ADMIN` first, then name, then employee ID).
- Active sessions and last active come from `UserSession` rows created at sign-in, touched while the JWT is valid, and revoked on logout. Blank last active means the person has never signed in.
- **Add New User** modal required fields: employee ID, name, designation, role, temporary password. Optional: email, phone, joining date.
- Temporary password must pass the existing `strongPassword` rules (at least 8 characters, upper, lower, digit). Confirm password in the modal.
- Create path: `User` + `Credential` (Argon2id, same parameters as `lib/auth/password.ts`), `accountStatus = ACTIVE`, `mustChangePassword = true`. The new person can sign in once and is forced to `/change-password`.
- Row actions: Change role, Reset password, and Deactivate/Activate sit in a sticky Actions column. Deactivate is available for `ACTIVE` and `PENDING_ACTIVATION` people (except self and the last active Admin). Activate is available for `DISABLED` people. Deactivated rows show a Deactivated tag next to the name.
- Deactivate opens a warning dialog. The Admin must type `Deactivate` exactly before the confirm button enables. The server action rejects a deactivate that is missing that confirmation.
- Password reset upserts `Credential` if the person has none. That is how CSV-imported people (usually `PENDING_ACTIVATION` and no password) get a first password. After a successful reset, set `accountStatus = ACTIVE` and `mustChangePassword = true` so they can sign in and must change the password.
- Enable/disable only switches `ACTIVE` ↔ `DISABLED` for people who already have a credential, except deactivating a `PENDING_ACTIVATION` row (no password required). Enabling a row with no credential is rejected: `Set a password before enabling this account.`
- No delete control. Disabled people and people with no credential cannot sign in (existing `authenticateCredentials` rule).

## Mutations and safety

All mutations are Admin-only server actions that call `lib/team/server` functions. Domain rules live in `lib/team/domain` and are unit-tested without Prisma.

Forbidden (plain error, no write):

- Disable or demote the signed-in Admin (actor `id` equals target `id`).
- Reset the signed-in Admin’s password from User Management (they use `/change-password`).
- Disable or change role away from `ADMIN` when the target is the last `ACTIVE` Admin (`role = ADMIN` and `accountStatus = ACTIVE`).
- Change `employeeId` after create.
- Duplicate `employeeId` or duplicate non-null `email`.

Duplicate and last-Admin checks run inside the same transaction as the write so a concurrent add cannot leave a partial row.

Audit every successful mutation on existing `AuditLog` with `actorId`, `targetId`, and `details` that never include a password or hash:

| Action | When |
|--------|------|
| `TEAM_USER_CREATED` | Add user |
| `TEAM_PROFILE_UPDATED` | Profile save (store changed field names only) |
| `TEAM_ROLE_CHANGED` | Role change (`from` / `to`) |
| `TEAM_PASSWORD_RESET` | Admin reset (`algorithm: "argon2id"`) |
| `TEAM_STATUS_CHANGED` | Enable/disable (`from` / `to`) |

Passwords are never logged, returned in action results, or embedded in client bundles.

## Code layout

Follow the ticket module shape:

- `lib/team/domain/` — validation and last-Admin / self-target guards
- `lib/team/server/` — Prisma reads/writes and presenters
- `app/(protected)/team/actions.ts` — server actions, `revalidatePath` for Team routes
- `app/(protected)/team/profile/page.tsx`
- `app/(protected)/team/profile/[employeeId]/page.tsx`
- `app/(protected)/team/profile/[employeeId]/loading.tsx`
- `app/(protected)/team/user-management/page.tsx`
- `app/(protected)/team/page.tsx` — redirect to profile
- `app/components/team-profile-workspace.tsx` — Admin directory + split profile
- `app/components/team-profile.tsx` — member profile view (`TeamProfileView`)
- Client components under `app/components/` for user-management table/modal

`app/(protected)/[section]/page.tsx` stops advertising `employee` as a coming-later title once Team pages exist.

## Errors and copy

Safe user-facing messages only. Examples:

- Duplicate employee ID: `That employee ID is already in use.`
- Duplicate email: `That email is already in use.`
- Last Admin: `The last active Admin cannot be disabled or demoted.`
- Self-target: `You cannot change your own role, disable your own account, or reset your own password here.`
- Unknown person: `This team member could not be found.`

Do not disclose whether a guessed URL belongs to a disabled user differently from a missing one on unauthorized requests; Admins who are allowed to list people may see status on the directory.

## Tests

- Unit: `requiredRolesForPath` / nav labels (Team children, no Employee); domain guards for self, last Admin, optional email/phone, employee ID digits; password strength on create/reset; presenters (`displayBlank` still empty on the member profile; directory `displayContact` → `Not set`).
- Integration: add user can authenticate and `mustChangePassword` is true; disable blocks login; profile update persists email/phone; duplicate employee ID or email leaves row counts unchanged; last Admin disable/demote does not write; password reset on a `PENDING_ACTIVATION` user with no credential creates the credential, sets `ACTIVE`, and allows login with forced password change.
- E2E: Admin opens Team / Profile, opens one member by employee ID; Admin opens User Management; CS Executive visiting `/team/profile` lands on Support Desk with forbidden notice; CS Executive `/profile` shows only that person’s profile (no edit, no directory).

`pnpm release:check` must pass before the module is treated as done.

## Out of scope

- Roster, Leave, and Attendance (see [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md))
- CS Executive profile edit (self-service mutations)
- Email/phone columns on the employee CSV
- Deleting users, changing employee IDs, 2FA, RLS
- Figma mock roles (Super Admin, Agent, Team Lead, Supervisor) and mock performance stats
- New HTTP API routes under `/api` for Team
