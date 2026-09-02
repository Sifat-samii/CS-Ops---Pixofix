# TUUO CS Ops executive release reason and Support Desk Claim rail

Date: 2026-09-01  
Last updated: 2026-09-02  
Status: Implemented

This file is **authoritative** for CS executive **Release** reasons and for the Support Desk **Claim rail** (always-on, Claim-first, headings). The Claim Client / Portal switch and mixed workstreams follow [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). Where it disagrees with [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) on when the Claim queue is shown, this file wins (the queue is always on the right). Ticket Views data still follows [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md) except executive Claim / Release / Unassigned as specified here. The left-rail catalog follows [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md).

Related: [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md), [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md), [2026-09-02-shift-boundary-attendance-design.md](./2026-09-02-shift-boundary-attendance-design.md) (auto Sign off releases). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Goal

Executives who return a ticket to the queue must write a short reason. Admin sees that reason on ticket Activity, in a notification, and on a Support Desk floor strip. Support Desk always shows queued live tickets in a right-hand Claim rail. Executives Claim and Release only from Support Desk. Views stays assignment-scoped for executives (My open, My pending customer, Following, New Clients, My Resolved) — no Unassigned, Resolved, Released, or Noise.

## Product language

- **Release reason** — required free text when a CS executive Releases. Not a status, not an internal note, not Gmail.
- **Claim rail** — the right-hand Support Desk list of unassigned live tickets. Executive heading is **Queue**; Admin heading is **Queue peek**. Claim-first and Present-gated stay. Client / Portal switch: [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md).

Identifiers stay `takeTicket`, `releaseTicket`, `view=mine`.

## Layers

| Layer | Change |
|------|--------|
| DB | `TicketRelease` (`ticketId`, `releasedById`, `previousAssigneeId`, `reason`, `cause` default `EXECUTIVE`, `createdAt`). Auto Sign off writes `cause` `AUTO_SIGN_OFF`. Keep `TICKET_RELEASED` audit. |
| Domain | `parseReleaseReason` — trim; 8–280 characters; throw a plain sentence. |
| Service | Executive `releaseTicket` requires reason, writes `TicketRelease`, notifies every active Admin (`TICKET_UPDATE`). Admin Release stays one-click and writes no reason row. |
| Activity | `listTicketActivity` includes releases: title `Ticket released`, detail is the reason. |
| Desk loader | Always load Claim items. Admin floor adds `recentReleases` (today `Asia/Dhaka`, newest 8, including `AUTO_SIGN_OFF`). |
| UI | Two-column Support Desk: Play left, sticky Claim rail right. Release on a Play card expands a required note. Admin floor shows Recent releases. |
| Views | Executives: no Unassigned (already), no bulk Claim/Release in the DOM, `bulkTicketAction` take/release Admin-only. Assignment-scoped defaults including Following stay; catalog is the default-views spec. |
| Email | None. |

## Rules

- Claim-first unchanged: executive queue rows are not links until Claim. `assertTicketAccess` unchanged.
- Claim stays disabled until Present (`claimAllowed`). Admin may Claim from the rail.
- Follower-only executives still cannot Claim or Release.
- Admin Unassigned view, bulk Claim/Release, and assign-other stay Admin.
- Human-only client email unchanged.

## UI

**Support Desk.** Header unchanged. Admin floor is full width (coverage + who/load + **Recent releases**: ticket number, releaser name, truncated reason, link; auto Sign off rows prefix **Auto sign-off**). Below that, `xl` two columns: left is executive Play (or Admin My Tickets when `liveTotal > 0`); right is the Claim rail (`32rem`, cap 12, executive heading **Queue**, Admin heading **Queue peek**, Claim button, Client / Portal switch and empty copy per [portal-mail spec](./2026-09-02-portal-mail-workspace-design.md)). Rail cards keep actions on one row. Admin Open ticket is the primary control; Claim is quiet (not pushed). Assign-other stays on Assignment (sidebar), not a second button on this page.

**Release.** Own live Play card: Release reveals `textarea` labelled “Release reason”, placeholder “Why are you returning this?”. Submit disabled until valid. Cancel collapses. Pending “Releasing…”.

**Activity.** “Ticket released” plus the reason and time.

**Notification.** Title `Ticket returned to the queue`. Body `{number}: {reason}`. Links to the ticket. One row per Admin, no 24h dedupe across people.

## Tests

- Unit: trim, too short, too long, valid sentence.
- Integration: executive without reason fails; with reason writes `TicketRelease` + Admin notifications + Activity; Admin release writes no reason row; bulk take/release refused for an executive.
- E2E: executive Support Desk shows Claim rail while My Tickets is present; Views has no Claim/Release bulk buttons.

## Out of scope

Preset reasons. Socket.io. Pruning `support-desk-board.tsx`. Next ticket on detail. Gmail. Changing `assertTicketAccess`.
