# Phase 5b — CS Ops SOP Knowledge Base Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: **Phase 5a handover complete** (`/workspace/handover` live, sign-off blocked). Content: [2026-08-23-cs-ops-sop-content.md](../specs/2026-08-23-cs-ops-sop-content.md). UX reference: Decision tree.html (library + wizard). Do **not** seed `team_sops.html` wording (Sheets/WhatsApp/Box).

**Goal:** Replace `/sop` ComingLater with a published CS Ops procedure library: admin editor, executive wizard, ticket-detail guidance for SOP-CS-01..03. SOP-CS-04 points at handover.

**Architecture:** Prisma `SopProcedure` → `SopScenario` → `SopStep`. Server `lib/sop/`. Checklist only — no ticket mutations, no email. Wizard completion is session-only.

**Tech Stack:** Same as master plan. Optional AI import parser from Decision tree.html `processAiImport()`.

## Global Constraints

- SOP completion does not change ticket status or send mail.
- Write actions `requireRole(["ADMIN"])`.
- `/sop` both roles; unpublished procedures visible to admin only.
- Step images optional (`imageObjectKey` via existing object store factory). Not required for seed.
- `pnpm release:check` at phase end.

## Files

- Create: migration, `lib/sop/domain/ai-import-parser.ts`, `lib/sop/server/sop-service.ts`, `lib/sop/server/sop-matcher.ts`, `lib/sop/server/sop-seed.ts`, `scripts/seed-sops.ts`, `app/(protected)/sop/page.tsx`, `app/(protected)/sop/[procedureId]/page.tsx`, `app/(protected)/sop/actions.ts`, `app/components/sop-library.tsx`, `app/components/sop-editor.tsx`, `app/components/sop-wizard.tsx`, `app/components/ticket-guidance-panel.tsx`, tests listed below
- Modify: `prisma/schema.prisma`, `app/(protected)/[section]/page.tsx` (stop rendering SOP ComingLater — dedicated routes win), `app/components/workspace-pages.tsx`, `lib/auth/authorization.ts` (already has `/sop`), `AGENTS.md`

---

### Task 1: Schema

```prisma
enum SopStepPriority {
  NORMAL
  HIGH
  CRITICAL
}

model SopProcedure {
  id            String        @id @default(cuid())
  code          String        @unique
  title         String
  description   String        @default("")
  roleTag       String        @default("CS_EXECUTIVE")
  clientTag     String?
  categoryTag   String?
  ruleText      String        @default("")
  published     Boolean       @default(false)
  sortOrder     Int           @default(0)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  scenarios     SopScenario[]
}

model SopScenario {
  id           String        @id @default(cuid())
  procedureId  String
  name         String
  sortOrder    Int           @default(0)
  steps        SopStep[]
  procedure    SopProcedure  @relation(fields: [procedureId], references: [id], onDelete: Cascade)
}

model SopStep {
  id             String          @id @default(cuid())
  scenarioId     String
  title          String
  description    String          @default("")
  actionItem     String          @default("I confirm this step is complete.")
  appPath        String?
  imageObjectKey String?
  priority       SopStepPriority @default(NORMAL)
  sortOrder      Int             @default(0)
  scenario       SopScenario     @relation(fields: [scenarioId], references: [id], onDelete: Cascade)
}
```

- [ ] Migration `sop_procedures`
- [ ] Commit `feat: SOP procedure schema`

---

### Task 2: Service CRUD

**Produces:** `listProcedures(prisma, { search?, publishedOnly })`, `getProcedure`, `createProcedure`, `updateProcedure`, `deleteProcedure`, `upsertScenario`, `upsertStep`, `reorderSteps`.

- [ ] Integration test CRUD in `tests/integration/sop.test.ts`
- [ ] Implement `lib/sop/server/sop-service.ts`
- [ ] Commit `feat: SOP server service`

---

### Task 3: Seed CS Ops content

**Files:** `lib/sop/server/sop-seed.ts`, `scripts/seed-sops.ts` (`pnpm tsx scripts/seed-sops.ts`), optional `package.json` script `db:seed-sops`.

Seed **exactly** the four procedures in the content spec (SOP-CS-01..04), published true. Idempotent on `code` (upsert).

Critical steps (priority CRITICAL) per spec: first-response send, delivery send, file notify, wait for handover ack, incoming accept.

- [ ] Integration test: after seed, `listProcedures` returns 4 published codes.
- [ ] Commit `feat: seed CS Ops SOP procedures`

---

### Task 4: AI import parser (admin, optional but in original Phase 5)

Port `processAiImport` from Decision tree.html: `**Task Title:**`, `**Client Name:**`, `**Category:**`, `**Task Description:**`, split `SCENARIO:`, `STEP N`, `**Step Title:**`, `**Step Description:**`, `**Checkbox Requirement:**`.

- [ ] `tests/unit/sop-ai-import-parser.test.ts` with fixture pasted text
- [ ] `parseAiImport(raw: string)`
- [ ] Commit `feat: SOP AI import parser`

---

### Task 5: Library, editor, wizard

Replace ComingLater at `/sop`:

- Library: search + cards (title, code, role tag). Admin: New, publish toggle. Executive: published only.
- Editor `/sop/[id]?edit=1` admin: scenarios/steps, import modal calling `parseAiImport` then `createProcedure`.
- Wizard `/sop/[id]` executive (and admin preview): checkbox gate, progress, ruleText at end, `appPath` links.

Empty/loading/error on all.

- [ ] E2E `tests/e2e/sop.spec.ts` — admin sees editor; executive completes SOP-CS-01 wizard
- [ ] Commit `feat: SOP library editor and executive wizard`

---

### Task 6: Ticket guidance

**Produces:**

```ts
matchProcedures(prisma, {
  category: TicketCategory,
  clientInternalName?: string,
  needsFirstResponse: boolean,
  hasFiles: boolean,
  hasClientDue: boolean,
}): Promise<SopProcedure[]>
```

Priority: clientTag+categoryTag > categoryTag > general published with null tags except SOP-CS-04 **excluded**. Apply content-spec extras: CS-01 if `needsFirstResponse`; CS-02 if due or REVISION; CS-03 if `hasFiles`.

Mount `TicketGuidancePanel` on ticket detail in `app/components/workspace-pages.tsx`. Links to `/sop/[id]`. Empty: hide panel.

- [ ] Unit test matcher
- [ ] E2E: REVISION ticket shows Delivery SOP link
- [ ] Update AGENTS.md `/sop` and ticket guidance
- [ ] `pnpm release:check`
- [ ] Commit `feat: ticket guidance SOP links`

## Exit criteria

- `/sop` live, four CS Ops SOPs seeded
- Wizard + admin editor
- Ticket guidance for 01–03; 04 not on ticket detail
- SOP text uses Support Desk, Send reply, Messages, `/workspace/handover` — never Sheets/WhatsApp/Box as the system of record
- `pnpm release:check` PASS
