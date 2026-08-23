# Codex agent prompt — TUUO CS Ops Phase 5–7

Copy everything below the line into a new Codex / VS Code agent chat in this repo.

---

You are implementing TUUO CS Ops from Phase 5 through Phase 7 in this repository.

## Read first (in this order)

1. `docs/superpowers/plans/2026-08-23-codex-handoff-phase-5-to-7.md`
2. `docs/superpowers/plans/2026-08-23-cs-ops-completion.md` (Global Constraints only, unless you need Phase 1 history)
3. `AGENTS.md`
4. Spec + plan for the **current** phase only (do not skip ahead)

Then implement **one phase at a time**. Stop for a recap after each phase’s `pnpm release:check`.

## Order

1. If Phase 4 production-pipeline files are uncommitted, commit them first (see handoff doc). Run `pnpm release:check` if the tree is dirty with Phase 4.
2. **Phase 5a handover** — spec `docs/superpowers/specs/2026-08-23-shift-ticket-handover-design.md` + plan `docs/superpowers/plans/2026-08-23-cs-ops-phase-5a-shift-handover.md`
3. **Phase 5b SOP** — spec `docs/superpowers/specs/2026-08-23-cs-ops-sop-content.md` + plan `docs/superpowers/plans/2026-08-23-cs-ops-phase-5-sop-knowledge-base.md`
4. **Phase 6** — `docs/superpowers/plans/2026-08-23-cs-ops-phase-6-analytics-admin.md`
5. **Phase 7** — `docs/superpowers/plans/2026-08-23-cs-ops-phase-7-polish-production.md` + team polish spec `docs/superpowers/specs/2026-08-17-team-profile-view-polish-design.md`

## Non-negotiable product rules

- Outbound client email only from human **Send reply** (`replyToTicketAction` + `assertHumanInitiatedClientReply`). Workers/SOP/handover must never send Gmail.
- Roles: `ADMIN` and `CS_EXECUTIVE` only. Enforce in server actions/services, not only UI.
- Handover is **not complete** until the incoming executive **Accepts**. Until then tickets stay assigned to the outgoing executive. Sign-off is **blocked** while they have actionable non-CLOSED tickets (including RESOLVED) **or** a PENDING handover they sent.
- Incoming handover recipients = executives **rostered on the next shift** (Morning 07–15 / Evening 15–23 / Night 23–07, Asia/Dhaka).
- Decline returns the batch to the sender (assignments unchanged).
- SOPs are **CS Ops native**. Do not paste `team_sops.html` (no Google Sheets / WhatsApp / Box as system of record). Content is already written in the SOP spec.
- Do not rename leftover ids `pixofix_cs_ops`, `pixofix-cs-ops`, `support@pixofix.test`.
- Loading, empty, error, pending/disabled on every new UI.
- Follow existing folders: `lib/<domain>/domain|server`, `app/(protected)/...`, `app/components/`, PGlite integration tests like `tests/integration/take-ticket.test.ts`.
- Read `node_modules/next/dist/docs/` before new App Router APIs.

## Code anchors (use these; do not create a second assignment/attendance stack)

- `lib/tickets/server/assignment-service.ts`
- `lib/attendance/server/attendance-service.ts` + `app/components/header-identity.tsx`
- `lib/roster/domain/shift-clock.ts` + `lib/roster/domain/base-shifts.ts` + `RosterSlot`
- `lib/auth/authorization.ts`
- `lib/notifications/server/notification-service.ts`
- `app/(protected)/[section]/page.tsx` ComingLater for `/sop`, `/analytics`, `/notice`
- `/leave/history` page exists; `requiredRolesForPath` currently returns `[]` — Phase 6 re-enables it

## Working style

- TDD where the plan includes tests.
- Bite-sized commits matching the plan messages.
- After each phase: `pnpm release:check` must PASS before starting the next phase.
- Update `AGENTS.md` when routes/behavior change.
- If a plan path disagrees with the repo, **the repo wins** — adapt the plan names (`countAssignedWorkTickets`, `TicketAssignmentSource`, `signOff`, `CS_EXECUTIVE`, `actionable`, PGlite `pushMigrations`) to the files you find.

## Start now

Begin with the Phase 4 git check, then Task 1 of Phase 5a. Do not implement SOP UI until handover sign-off blocking and Accept-gated reassignment are tested.
