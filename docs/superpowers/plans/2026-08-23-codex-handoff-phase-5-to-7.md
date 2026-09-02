# Codex handoff — Phase 5 through Phase 7

Date: 2026-08-23  
Last updated: 2026-08-30  
From: Cursor session (Phase 4 implemented; Phase 5 redesigned)  
To: Codex / VS Code agent

Snapshot of 2026-08-23. Later phases shipped; do not treat the phase table below as current status. Ticket detail UI is `app/components/ticket-detail-workspace.tsx` — `workspace-pages.tsx` was deleted.

## Current program state

| Phase | Plan | Status |
|-------|------|--------|
| 1 Trust + triage | `docs/superpowers/plans/2026-08-23-cs-ops-completion.md` | Shipped (committed) |
| 2 Operations engine | `docs/superpowers/plans/2026-08-23-cs-ops-phase-2-operations-engine.md` | Shipped |
| 3 Support desk excellence | `docs/superpowers/plans/2026-08-23-cs-ops-phase-3-support-desk-excellence.md` | Shipped |
| 4 Production pipeline | `docs/superpowers/plans/2026-08-23-cs-ops-phase-4-production-pipeline.md` | Implemented; **verify git status** — may still be uncommitted in working tree |
| 5a Shift handover | `docs/superpowers/plans/2026-08-23-cs-ops-phase-5a-shift-handover.md` | **Not started — do this first** |
| 5b SOP library | `docs/superpowers/plans/2026-08-23-cs-ops-phase-5-sop-knowledge-base.md` | Not started — **after 5a** |
| 6 Analytics + admin | `docs/superpowers/plans/2026-08-23-cs-ops-phase-6-analytics-admin.md` | Not started |
| 7 Polish + production | `docs/superpowers/plans/2026-08-23-cs-ops-phase-7-polish-production.md` | Not started |

Master constraints: `docs/superpowers/plans/2026-08-23-cs-ops-completion.md` Global Constraints. Human-only client email spec: `docs/superpowers/specs/2026-08-23-human-only-client-email-policy.md`.

## Do this first (before any Phase 5 code)

1. `git status` / `git log -15`. If Phase 4 files are uncommitted (`lib/jobs/bullmq-queue.ts`, `lib/storage/minio.ts`, `lib/antivirus/clamav.ts`, `app/(protected)/admin/email-events/`, etc.), **commit Phase 4** with the plan’s commit messages (or one `feat: production pipeline BullMQ MinIO ClamAV ingest resilience`) **after** `pnpm release:check` if feasible.
2. Confirm `/sop` is still `ComingLater` via `app/(protected)/[section]/page.tsx`.
3. Confirm assignment is create-only in `lib/tickets/server/assignment-service.ts` and `/workspace/assignment` is ADMIN-only.

## Execution order (strict)

```
Phase 4 commit (if needed)
  → 5a Handover (spec + plan)
  → 5b SOP (content spec + plan)
  → Phase 6
  → Phase 7
```

Do not seed or ship SOP-CS-04 until `/workspace/handover` exists. Do not copy `team_sops.html` into the product.

## Specs to obey

| File | Why |
|------|-----|
| `docs/superpowers/specs/2026-08-23-shift-ticket-handover-design.md` | Handover rules, ack gate, sign-off block |
| `docs/superpowers/specs/2026-08-23-cs-ops-sop-content.md` | Exact SOP wording and matcher rules |
| `docs/superpowers/specs/2026-08-17-team-profile-view-polish-design.md` | Phase 7 task 1 |
| `docs/superpowers/specs/2026-08-17-roster-leave-attendance-design.md` | Leave history context for Phase 6 |

## Real code anchors (do not invent parallel trees)

| Concern | Path |
|---------|------|
| Roles / nav | `lib/auth/authorization.ts` |
| Assign | `lib/tickets/server/assignment-service.ts` (`createTicketAssignment`, `countAssignedWorkTickets`, `drainQueue`) |
| Take ticket | `lib/tickets/server/ticket-service.ts` `takeTicket` |
| Sign-off | `lib/attendance/server/attendance-service.ts` `signOff`, `getClockMenuState` |
| Sign-off UI | `app/components/header-identity.tsx` |
| Incoming shift clock | `lib/roster/domain/shift-clock.ts` `isShiftRunningAt` |
| Base shifts | `lib/roster/domain/base-shifts.ts` |
| Roster slots | `prisma/schema.prisma` `RosterSlot` + `lib/roster/server/roster-service.ts` |
| Notify | `lib/notifications/server/notification-service.ts` `notifyUser` |
| Activity | `lib/tickets/server/ticket-activity.ts` |
| Ticket detail UI | `app/components/ticket-detail-workspace.tsx` |
| ComingLater SOP/analytics/notice | `app/(protected)/[section]/page.tsx` |
| Leave history page exists, auth denied | `app/(protected)/leave/history/page.tsx` vs `requiredRolesForPath` returning `[]` for `/leave/history` |
| Integration harness | `tests/integration/take-ticket.test.ts` (PGlite) |
| Release | `pnpm release:check` |

## Locked product rules (Phase 5a)

- Tickets stay on outgoing until incoming **Accepts**.
- Sign-off blocked for `RESOLVED` and any PENDING handover.
- Recipients = rostered on **next** shift only.
- Decline = tickets stay on sender; sign-off still blocked.
- No Gmail from handover.

## How to work

Follow each plan’s Task checkboxes. TDD where the plan shows tests. Small commits. After each phase: `pnpm release:check`. Update `AGENTS.md` routes when you add `/workspace/handover` and replace `/sop`.

Copy-paste starter prompt: `docs/superpowers/plans/2026-08-23-codex-agent-prompt.md`.
