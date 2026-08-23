# Phase 7 — Polish and Production Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 1–6 complete.

**Goal:** Team profile polish, honest file manager, extended health, docs, launch checklist.

**Architecture:** Small UI/docs/health changes. Optional MinIO for team files only if Phase 4 object store is already wired.

**Tech Stack:** Same as master plan.

## Global Constraints

Inherit master plan. Do not weaken auth. Do not send client email from health/docs work.

## Files

- Modify: `app/components/team-profile.tsx`, `lib/team/server/presenters.ts`, `app/api/health/route.ts`, `app/components/file-manager.tsx`, `AGENTS.md`, `CONTEXT.md`, `.env.example`, `docs/runbooks/office-server.md`
- Create: `docs/runbooks/production-launch-checklist.md`
- Tests: `tests/unit/team-presenters.test.ts`, `tests/e2e/health.spec.ts`

---

### Task 1: Team profile view polish

Follow [2026-08-17-team-profile-view-polish-design.md](../specs/2026-08-17-team-profile-view-polish-design.md) exactly.

- Optional fields: `Not set` (reuse directory helper)
- Missing metrics: `Not available yet`
- Joining date: never `Joined Not set`
- Employee ID: `font-mono`, not accent color
- Spacing / Edit Profile class per spec

- [ ] Update unit tests first
- [ ] Implement presenters + view
- [ ] Commit `feat: team profile view polish`

---

### Task 2: File manager honesty

`app/components/file-manager.tsx` is frontend-only today.

- If Phase 4 MinIO env is standard in office compose: optional `team-files` prefix using existing `getObjectStore()` — still require auth on every action.
- Else: UI copy **Local browser only — files are not stored on the server.** Keep loading/empty/error. Do not imply a shared drive.

- [ ] Document the decision in AGENTS.md Known gaps or Routes `/workspace/files`
- [ ] Commit `feat: file manager production behavior`

---

### Task 3: Health and observability

Extend `GET /api/health` (already has DB + Gmail watch age):

- `queues`: BullMQ enabled boolean + optional counts (no Redis password)
- `workerLastTickAt` if you add a cheap heartbeat (file or `SystemSetting` key `worker.lastTickAt` updated in `worker.ts`)
- Keep Gmail watch fields
- Ollama up/degraded (existing pattern)
- Never log secrets or mail bodies

- [ ] Unit or e2e: 200 when DB up; JSON shape includes `checks`
- [ ] Commit `feat: extended health endpoint`

---

### Task 4: Documentation and launch checklist

Create `docs/runbooks/production-launch-checklist.md`:

- Human-only client email + CI test present
- Dual mailbox OAuth + watch
- Redis / MinIO / ClamAV in prod compose
- Backup restore
- `pnpm release:check` on office server
- Handover + SOP live
- Analytics / notice / leave history
- No automated client email

Update `AGENTS.md`, `CONTEXT.md`, `.env.example`, `docs/runbooks/office-server.md` for new routes: `/workspace/handover`, live `/sop`, `/analytics`, `/notice`, `/leave/history`.

- [ ] Commit `docs: production launch checklist and AGENTS sync`

---

### Task 5: Final release gate

- [ ] `pnpm release:check` PASS
- [ ] Fix regressions
- [ ] Commit `chore: phase 7 complete — production ready`

## Exit criteria

- Team profile polish shipped
- File manager copy/behavior honest
- Health extended
- Docs + checklist current
- Program `pnpm release:check` PASS

## Program done when

All seven phases merged, including Phase 5a handover ack + blocked sign-off and CS Ops SOP library (not the old HTML pack).
