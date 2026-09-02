# TUUO CS Ops Ticket Detail Workspace Design

Date: 2026-08-30  
Last updated: 2026-09-01  
Status: Approved, shipped (page 3 of the Zendesk-style workspace rework)

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md), [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md), [2026-08-23-human-only-client-email-policy.md](./2026-08-23-human-only-client-email-policy.md), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md), [2026-08-31-zendesk-ticket-tabs-design.md](./2026-08-31-zendesk-ticket-tabs-design.md), [2026-08-31-ticket-conversation-inbox-design.md](./2026-08-31-ticket-conversation-inbox-design.md), [2026-08-31-ticket-number-serials-design.md](./2026-08-31-ticket-number-serials-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

This spec **supersedes** Support Desk identity and Closed-reopen rules for ticket detail and ingest. Where this file disagrees with the 2026-08-21 Support Desk spec on Closed, Gmail uniqueness, or detail chrome, **this file wins**. Detail **chrome** (flush panes, followers) is superseded by [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md). The **tab strip** is superseded by [2026-08-31-zendesk-ticket-tabs-design.md](./2026-08-31-zendesk-ticket-tabs-design.md). The **center conversation** (inbox bubbles, quote stripping, inbound Gmail plaintext, reply signature, Conversation CC) is superseded by [2026-08-31-ticket-conversation-inbox-design.md](./2026-08-31-ticket-conversation-inbox-design.md). Resolved (`RESOLVED`) still reopens on the same ticket. Support Desk layout is unchanged. Ticket Views chrome is specified in [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md).

## Goal

Make `/workspace/tickets/[ticketId]` the core agent workspace: a Zendesk-style three-pane page (metadata, thread + composer, customer context) with Public reply vs Internal note, macros, and Submit-as status. **Closed is final.** An actionable customer reply on a Closed ticket creates a linked **follow-up ticket** on the same Gmail thread instead of reopening the Closed row.

## Scope

In this work:

- Closed-is-final ingest, follow-up tickets, 4-day Solved → Closed worker
- Three-pane detail shell: client, assignee search, tags, priority, Take/Release
- Customer context rail (client card + historic tickets)
- Composer: Public reply / Internal note canvas, macros insert, Submit as
- Rich text via the Messages formatting dialect (generated HTML on send); outbound attachments scanned then attached to Gmail

Not in this work: Support Desk dashboard, Ticket Views list, a Zendesk form builder, `ORDER_DESK`, auto-ack email, Closed → Open, macros that mutate fields, adding cmdk or DOMPurify, moving leftover `SupportDeskView` / `AssignmentView`.

## Roles and access

View access is specified in [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md): Admin, assignee, or explicit follower. Work mutations stay Admin or assignee. The original “executives open only assigned tickets” line here is superseded there.

UI **Create follow-up** Takes the actor (`SELF`) before redirect so an executive is not sent to an unassigned ticket (which the guard would deny). Ingest-created follow-ups stay unassigned and enter the queue. `drainQueue` still runs only on Present / Online, not at ingest.

Take, Release, Admin assign-other, and Present (Online, Busy, or On Break) gates stay the existing assignment rules. `reassignTicket` still has no Present check.

## Status model

Keep the six statuses. UI copy uses `statusLabel()`:

| Code | UI |
|------|-----|
| `NEW` | New |
| `OPEN` | Open |
| `PENDING_CUSTOMER` | Pending |
| `ON_HOLD` | On hold |
| `RESOLVED` | **Solved** |
| `CLOSED` | Closed |

`NEW` is untouched and unassigned. `OPEN` is assigned and being worked. There is no In progress status.

`CLOSED` has **no** outgoing transitions. `statusAfterCustomerReply` maps only `RESOLVED` → `OPEN`. Closed is never reopened.

| Event | Result |
|-------|--------|
| Actionable customer reply on Solved | Same ticket → `OPEN`. Notify “Ticket reopened” if assigned. |
| Actionable customer reply on Closed | Closed row unchanged. New follow-up ticket (`NEW`, next mailbox serial `number` via `workstreamForMailbox`, `followUpOfId`). Parent keeps its `S-` / `D-` number. New inbound only. No Gmail. No “Ticket reopened”. Unassigned; no assignee notify until someone Takes or is assigned. |
| Noise on any status, including Closed | Append message. No reopen. No follow-up. |
| Solved with `resolvedAt` older than 4 × 24h | Worker → Closed, reason `Auto-closed after 4 days solved`. Never `sendReply`. |
| Noise auto-close at ingest | Unchanged (`Auto-closed: not actionable`). A later **actionable** reply on that Closed ticket creates a follow-up. |
| Agent on Closed | Composer off. Create follow-up (Takes actor). |
| Public reply from New with no Submit-as | Same ticket → `OPEN`. |
| Public reply from Open with no Submit-as | Status stays Open. |
| Public reply or note with Submit-as | Apply the requested allowed status. |

Sign-off and handover stay `actionable && status !== "CLOSED"`. **Solved still blocks sign-off.** Auto-close is what eventually clears it. Handover already excludes Closed.

## Gmail identity

At most **one non-Closed** ticket per `(mailboxId, gmailThreadId)`. Several Closed tickets may share that thread (a follow-up chain).

- Drop `@@unique([mailboxId, gmailThreadId])`.
- SQL partial unique: `status <> 'CLOSED'` on `(mailboxId, gmailThreadId)`.
- Non-unique `@@index([mailboxId, gmailThreadId])` for lookups. Prisma cannot express the partial unique; keep it in the migration only.
- `followUpOfId` self-relation (`TicketFollowUp`), `onDelete: Restrict`.
- Follow-up **reuses** `gmailThreadId` so `sendReply` stays on the real Gmail conversation.
- `TicketMessage` uniqueness stays `(ticketId, gmailMessageId)`. Mailbox-scoped message-id idempotency stays. Follow-ups only receive **new** Gmail ids. Do not re-home history.

`findCurrentTicketForThread`: non-Closed row first; else latest Closed. Both ingest entrypoints use it (`ingestInboundEmail` and `ingestMailboxAuthoredMessage`). Mailbox-authored outbound attaches to the current non-Closed sibling; if only Closed siblings exist, **skip** (do not create a follow-up from mailbox From).

Follow-up create locks the Closed parent (`SELECT … FOR UPDATE`), re-checks no open sibling, then inserts. The partial unique is the backstop.

`createFollowUpFromClosed` is the only create path (ingest and the UI action). Copy: mailbox, thread, subject, customer, `clientId`, tags, category, intake, project ref, priority, workstream, `actionable`. Fresh SLA clock. No copied messages. Ingest: unassigned. UI: Take the actor.

Never auto-merge two different Gmail threads. Project reference still means **related tickets**, not a merge.

## Layout

Three panes on `xl+`; stack on small screens. Composer **below** the thread. Reuse `ui-panel` / `ui-field` / `ui-btn`. Live UI is `app/components/ticket-detail-workspace.tsx` (`TicketDetailView` takes `{ workspace: TicketDetailWorkspace }` from `loadTicketDetailWorkspace` / `toTicketDetailWorkspace` in `lib/tickets/server/ticket-detail.ts`; the page is a thin adapter). The old `workspace-pages.tsx` leftover is deleted.

**Left — metadata:** Chrome for this column is specified in [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md) (requester name/email/client with no avatar, Admin assignee dropdown, followers, Type / priority / Topic). Historical for this slice: client and customer email prominent; assignee + Take / Release; Admin filterable listbox of Busy/On Break executives (`listPresentExecutives`, match name or employee id; no cmdk); priority; tags; category and intake (this app’s “ticket forms” — not a Zendesk Form entity); Work vs Noise; project ref; client due; SOP, assets, related-by-project-ref lower in the column.

**Center:** inbox thread (see the conversation-inbox spec; oldest first, no Newest first toggle); presence banner and `replyBlocked` from `ticketPresenceView()` (boolean, not string-matching `"drafting a reply"`). Closed: banner + Create follow-up.

**Composer:** one Public reply / Internal note control; note mode uses a warning/tan canvas labeled Internal note. Public reply uses `sendTicketReply` + `assertHumanInitiatedClientReply`. Notes use `addInternalNote` and never Gmail. Macros = mailbox `ReplyTemplate` insert-only. AI first-response Insert-only. Submit as Open / Pending / On hold / Solved (`submitAsOptions` / `conversationSubmit`; never Closed), with the current status selected. **Submit** beside Send reply applies `changeStatusAction` without a reply and is disabled when the selection is the current status. Follower-only executives do not see Submit as. Keep accessible names `Reply message` and `Send reply` where possible.

**Right — customer context:** icon-rail apps (Client details by default, AI assist, Knowledge base, Attachments, Activity). Client details still stacks requester + Interaction history. The other apps each fill the drawer (see the 08-31 Zendesk spec). `getClient` when `clientId` is set. `listCustomerTicketHistory`: same `clientId` **or** exact `customerEmail`, cap 50, newest first, includes the current ticket, first inbound `textBody` for the hover preview; executives stay assignment/follower scoped (`assertTicketAccess`). Original / follow-up links sit in **More on this ticket**, not this rail.

**Phase 4:** Messages format toolbar → generated HTML subset → `htmlBody` on send. Inbound thread keeps showing stored `textBody` as Gmail plaintext (see the conversation-inbox spec); `loadTicketDetailWorkspace` does not pass `htmlBody` to the client. Outbound files: scan with `lib/attachments/pipeline.ts` **before** Gmail; extend MIME. Internal-note files stay on ticket `Attachment`, never Gmail. Do not render inbound HTML. Do not add DOMPurify.

## Actions

- Historical: this slice wired `takeTicketAction` / `releaseTicketAction` / `assignTicketAction` / `reassignTicketAction` on detail. Live Admin assign/release on detail is `setTicketAssigneeAction` (08-31). Support Desk has no bulk bar; executives Claim/Release from Shift Play (Release requires a reason). Views bulk Claim/Release is Admin-only ([2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md)).
- Add `updateTicketPriorityAction` and `mutateTicketTagsAction` (services already exist; only bulk UI used them).
- `createFollowUpTicketAction`: parent must be Closed; Take actor; redirect to the new id.
- `replyToTicketAction` / `addInternalNoteAction` gain optional `afterStatus`. `recordAgentReply` moves New → Open when `afterStatus` is omitted; otherwise it applies the requested status.

## Human-only email

Follow-up create, auto-close, and ingest never call `sendReply`. Outbound mail still requires explicit Send reply.

## Testing

- Unit: Closed has no transitions; `statusAfterCustomerReply("CLOSED")` stays Closed; follow-up copy; auto-close cutoff; `statusLabel`; history scoping; `submitAsOptions` never includes Closed (`tests/unit/submit-as.test.ts`).
- Integration: Solved still reopens; Closed creates a follow-up and stays Closed; noise does not follow-up; partial unique; mailbox-authored attaches to the current sibling; message-id idempotency; UI follow-up is assigned to the actor; ingest follow-up is unassigned; Submit-as after reply; Admin assign accepts Present (Online, Busy, or On Break); send still auth-before-Gmail; notes never outbound.
- E2E: client + assignee; public vs internal; Closed disables composer; collision still disables Send; Submit as Pending without a reply.

## Out of scope

Views list, Support Desk layout, configurable ticket forms, ORDER_DESK hub, auto-ack, Closed → Open, macros that set fields, cmdk, DOMPurify, analytics reopen metrics.
