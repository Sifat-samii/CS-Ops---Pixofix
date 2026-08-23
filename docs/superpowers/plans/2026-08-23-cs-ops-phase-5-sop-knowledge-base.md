# Phase 5 — SOP Knowledge Base Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phase 4 complete (MinIO for step images).

**Goal:** Replace `/sop` coming-later shell with a procedure library ported from Decision tree.html — admin editor, executive step wizard, ticket guidance links.

**Architecture:** New Prisma models `SopProcedure`, `SopScenario`, `SopStep`. Server modules under `lib/sop/`. No Google Apps Script. SOP completion does not mutate tickets or send email.

**Tech Stack:** Same as master plan. AI import parser ported from HTML prototype JavaScript.

## Global Constraints

(Inherit from master plan. SOP is checklist-only — no automated ticket actions.)

---

## Files

- Create: `prisma/migrations/…_sop/migration.sql`, `lib/sop/domain/ai-import-parser.ts`, `lib/sop/server/sop-service.ts`, `lib/sop/server/sop-matcher.ts`, `app/(protected)/sop/page.tsx`, `app/(protected)/sop/[procedureId]/page.tsx`, `app/(protected)/sop/actions.ts`, `app/components/sop-library.tsx`, `app/components/sop-editor.tsx`, `app/components/sop-wizard.tsx`, `app/components/ticket-guidance-panel.tsx`, `tests/unit/sop-ai-import-parser.test.ts`, `tests/integration/sop.test.ts`, `tests/e2e/sop.spec.ts`
- Modify: `prisma/schema.prisma`, `app/(protected)/[section]/page.tsx`, `app/components/workspace-pages.tsx`, `app/components/account-menu.tsx`, `lib/auth/authorization.ts`, `AGENTS.md`

---

### Task 1: SOP schema + seed

**Files:**
- Modify: `prisma/schema.prisma`

```prisma
model SopProcedure {
  id          String   @id @default(cuid())
  title       String
  description String   @default("")
  clientTag   String?
  categoryTag String?
  published   Boolean  @default(false)
  sortOrder   Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  scenarios   SopScenario[]
}

model SopScenario {
  id          String   @id @default(cuid())
  procedureId String
  name        String
  sortOrder   Int      @default(0)
  steps       SopStep[]
  procedure   SopProcedure @relation(fields: [procedureId], references: [id], onDelete: Cascade)
}

model SopStep {
  id              String   @id @default(cuid())
  scenarioId      String
  title           String
  description     String   @default("")
  actionItem      String   @default("I confirm this step is complete.")
  imageObjectKey  String?
  sortOrder       Int      @default(0)
  scenario        SopScenario @relation(fields: [scenarioId], references: [id], onDelete: Cascade)
}
```

- [ ] **Step 1: Write migration**
- [ ] **Step 2: Run** `pnpm db:migrate`
- [ ] **Step 3: Seed 2 sample procedures** (revision + new order) in migration or script
- [ ] **Step 4: Commit** `feat: SOP procedure schema`

---

### Task 2: SOP service layer

**Files:**
- Create: `lib/sop/server/sop-service.ts`

**Interfaces:**
- `listProcedures(prisma, { search?, publishedOnly })`
- `getProcedure(prisma, id)`
- `createProcedure`, `updateProcedure`, `deleteProcedure` (admin)
- `upsertScenario`, `upsertStep`, `reorderSteps` (admin)

- [ ] **Step 1: Integration test** CRUD roundtrip
- [ ] **Step 2: Implement service** with `requireRole(["ADMIN"])` in actions layer
- [ ] **Step 3: Commit** `feat: SOP server service`

---

### Task 3: AI import parser

**Files:**
- Create: `lib/sop/domain/ai-import-parser.ts`
- Test: `tests/unit/sop-ai-import-parser.test.ts`

Port regex logic from Decision tree.html `processAiImport()`:
- Parse `**Task Title:**`, `**SCENARIO:**`, `STEP N`, `**Step Title:**`, etc.

- [ ] **Step 1: Unit test** with sample pasted text from prototype
- [ ] **Step 2: Implement** `parseAiImport(raw: string): ParsedProcedure`
- [ ] **Step 3: Commit** `feat: SOP AI import parser`

---

### Task 4: SOP library + editor (admin)

**Files:**
- Create: `app/components/sop-library.tsx`, `app/components/sop-editor.tsx`, `app/(protected)/sop/page.tsx`, `app/(protected)/sop/actions.ts`

Replace coming-later at `/sop`:
- Search, card grid (like prototype index)
- Admin: New SOP, Import AI draft modal, edit scenarios/steps, image upload via MinIO
- Executive: read-only library

- [ ] **Step 1: Route** `/sop` both roles; write actions admin-only
- [ ] **Step 2: Library page** loading/empty/error
- [ ] **Step 3: Editor** on `/sop/[procedureId]` for admin
- [ ] **Step 4: E2E** admin creates procedure
- [ ] **Step 5: Commit** `feat: SOP library and admin editor`

---

### Task 5: Executive wizard (viewer mode)

**Files:**
- Create: `app/components/sop-wizard.tsx`, `app/(protected)/sop/[procedureId]/page.tsx`

Port viewer wizard from prototype:
- Progress bar, step checkbox gate, next/complete
- No persistence required for completion v1 (optional `SopCompletion` later)

- [ ] **Step 1: Wizard component** with loading/empty
- [ ] **Step 2: Viewer mode** for CS_EXECUTIVE
- [ ] **Step 3: E2E** executive completes checklist
- [ ] **Step 4: Commit** `feat: SOP executive step wizard`

---

### Task 6: Ticket guidance panel

**Files:**
- Create: `lib/sop/server/sop-matcher.ts`, `app/components/ticket-guidance-panel.tsx`
- Modify: `workspace-pages.tsx`

**Interfaces:**
- `matchProcedures(prisma, { category: TicketCategory, clientInternalName?: string })` — match `categoryTag` and/or `clientTag`

- [ ] **Step 1: Unit test** matcher priority (client+category > category > general)
- [ ] **Step 2: Guidance panel** on ticket detail with links to `/sop/[id]`
- [ ] **Step 3: E2E** ticket with REVISION shows revision SOP link
- [ ] **Step 4: Update AGENTS.md** `/sop` route description
- [ ] **Step 5: Run** `pnpm release:check`
- [ ] **Step 6: Commit** `feat: ticket guidance SOP links`

---

## Phase 5 exit criteria

- `/sop` live for both roles
- Admin CRUD + AI import
- Executive wizard
- Ticket detail guidance panel
- `pnpm release:check` PASS
