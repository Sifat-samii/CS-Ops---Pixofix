# Phase 7 — Polish and Production Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 1–6 complete.

**Goal:** Close approved polish specs, production health observability, file manager decision, documentation, launch checklist.

**Architecture:** Minimal changes — mostly UI copy, health endpoints, docs, optional MinIO for file manager.

**Tech Stack:** Same as master plan.

## Global Constraints

(Inherit from master plan.)

---

## Files

- Modify: `app/components/team-profile.tsx`, `lib/team/server/presenters.ts`, `app/api/health/route.ts`, `app/components/file-manager.tsx`, `AGENTS.md`, `CONTEXT.md`, `.env.example`, `docs/runbooks/office-server.md`, `tests/unit/team-presenters.test.ts`, `tests/e2e/health.spec.ts`

---

### Task 1: Team profile view polish

Per [2026-08-17-team-profile-view-polish-design.md](../specs/2026-08-17-team-profile-view-polish-design.md):

**Files:**
- Modify: `app/components/team-profile.tsx`, `lib/team/server/presenters.ts`, `tests/unit/team-presenters.test.ts`

- [ ] **Step 1: Update tests** — optional fields render `Not set`; performance metrics `Not available yet`
- [ ] **Step 2: Run tests** — FAIL
- [ ] **Step 3: Implement** presenter helpers; remove `displayBlank` if unused
- [ ] **Step 4: Visual density** tweaks per spec (spacing, Edit Profile button class)
- [ ] **Step 5: Run** `pnpm test tests/unit/team-presenters.test.ts` — PASS
- [ ] **Step 6: Commit** `feat: team profile view polish`

---

### Task 2: File manager — MinIO-backed or explicit local-only

**Decision gate:** If Phase 4 MinIO is configured in office-server compose, wire upload/download to a `team-files` bucket. Else, update UI copy to state “Local browser only — files are not stored on server.”

**Files:**
- Modify: `app/components/file-manager.tsx`, optionally `app/(protected)/workspace/files/actions.ts`

- [ ] **Step 1: Document decision** in component header and AGENTS.md
- [ ] **Step 2: If MinIO:** server actions upload/list/download with auth
- [ ] **Step 3: If local-only:** remove misleading “manager” language; keep honest empty/error states
- [ ] **Step 4: Commit** `feat: file manager production behavior`

---

### Task 3: Health and observability

**Files:**
- Modify: `app/api/health/route.ts`, `worker.ts` (heartbeat file or DB row)

Health response additions:
- `queues`: depth or in-memory processed count
- `workerLastTickAt`
- `gmailWatchAgeHours` per mailbox
- `ollama`: up/down (existing degraded pattern)

- [ ] **Step 1: Unit test** health shape
- [ ] **Step 2: Implement** without logging secrets
- [ ] **Step 3: E2E** `/api/health` returns 200 when DB up
- [ ] **Step 4: Commit** `feat: extended health endpoint`

---

### Task 4: Documentation and launch checklist

**Files:**
- Modify: `AGENTS.md`, `CONTEXT.md`, `.env.example`, `docs/runbooks/office-server.md`
- Create: `docs/runbooks/production-launch-checklist.md`

Checklist items (adapted from SQL plan §16):
- Human-only client email policy verified
- Dual mailbox OAuth + watch
- Redis/MinIO/ClamAV in compose
- Backup restore tested
- `pnpm release:check` on office server
- No automated client email regression test in CI

- [ ] **Step 1: Update all docs** with new routes, env vars, phases shipped
- [ ] **Step 2: Launch checklist** markdown
- [ ] **Step 3: Commit** `docs: production launch checklist and AGENTS sync`

---

### Task 5: Final release gate

- [ ] **Step 1: Run** `pnpm release:check`
- [ ] **Step 2: Fix** any regressions
- [ ] **Step 3: Tag** release notes in CHANGELOG if project uses one
- [ ] **Step 4: Commit** `chore: phase 7 complete — production ready`

---

## Phase 7 exit criteria

- Team profile polish shipped
- File manager behavior documented and honest
- Health endpoint extended
- Docs + launch checklist current
- Full program `pnpm release:check` PASS

---

## Program completion definition

All seven phases merged. System meets:

- Zero automated client email (guard + CI test)
- Smart triage with human apply + draft-first-response UX
- SLA worker + in-app notifications + presence
- Excellent Support Desk (table + board, take ticket, templates, activity)
- Production pipeline (BullMQ, MinIO, ClamAV, Gmail hardening)
- SOP library linked to tickets
- Admin analytics + notices + leave history
- Team polish + observability + runbooks
