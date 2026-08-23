# Phase 4 — Production Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Prerequisites: Phases 1–3 complete.

**Goal:** Production-grade ingest pipeline — BullMQ, MinIO, ClamAV, Gmail watch renewal, ingest resilience.

**Architecture:** Factory pattern already in `lib/jobs/queue.ts`, `lib/storage/factory.ts`, `lib/antivirus/factory.ts`. Wire real implementations when env vars set; keep in-memory fallback for local dev.

**Tech Stack:** BullMQ + Redis, MinIO S3 API, ClamAV TCP, existing Gmail adapters.

## Global Constraints

(Inherit from master plan. Queue jobs must not send client email.)

---

## Files

- Create: `lib/jobs/bullmq-queue.ts`, `lib/storage/minio.ts`, `lib/antivirus/clamav.ts`, `lib/tickets/domain/subject-ticket-match.ts`, `lib/settings/excluded-senders.ts`, `app/(protected)/admin/email-events/page.tsx` (or workspace admin slice), `tests/unit/subject-ticket-match.test.ts`, `tests/integration/attachment-scan.test.ts`
- Modify: `lib/jobs/queue.ts`, `lib/jobs/processors.ts`, `worker.ts`, `lib/storage/factory.ts`, `lib/antivirus/factory.ts`, `lib/gmail/watch.ts`, `lib/tickets/server/ticket-service.ts`, `.env.example`, `docker-compose.yml` (if needed), `docs/runbooks/gmail-pubsub.md`

---

### Task 1: BullMQ queue adapter

**Files:**
- Create: `lib/jobs/bullmq-queue.ts`
- Modify: `lib/jobs/queue.ts`, `package.json` (add `bullmq` dependency)

- [ ] **Step 1: Add dependency** `pnpm add bullmq ioredis`
- [ ] **Step 2: Implement** `createJobQueue(name)` — returns BullMQ when `REDIS_URL`, else `InMemoryQueue`
- [ ] **Step 3: Migrate** `gmailSyncQueue`, `aiInsightQueue` to factory
- [ ] **Step 4: Register workers** in `worker.ts` for each queue
- [ ] **Step 5: Integration test** — enqueue survives process (optional skip if no Redis in CI — use conditional)
- [ ] **Step 6: Commit** `feat: BullMQ queue adapter with in-memory fallback`

---

### Task 2: MinIO object store

**Files:**
- Create: `lib/storage/minio.ts`
- Modify: `lib/storage/factory.ts`, `lib/attachments/pipeline.ts`

Env: `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`

- [ ] **Step 1: Implement** S3-compatible put/get/delete
- [ ] **Step 2: Wire factory** when env present
- [ ] **Step 3: Integration test** upload + signed download URL
- [ ] **Step 4: Update** `.env.example`
- [ ] **Step 5: Commit** `feat: MinIO object store adapter`

---

### Task 3: ClamAV scanner

**Files:**
- Create: `lib/antivirus/clamav.ts`
- Modify: `lib/antivirus/factory.ts`

Env: `CLAMAV_HOST`, `CLAMAV_PORT`

- [ ] **Step 1: Implement** INSTREAM scan
- [ ] **Step 2: Wire factory**
- [ ] **Step 3: Integration test** clean file → CLEAN; eicar test string → INFECTED
- [ ] **Step 4: Commit** `feat: ClamAV scanner adapter`

---

### Task 4: Gmail watch renewal

**Files:**
- Modify: `worker.ts`, `lib/gmail/watch.ts`, `lib/gmail/maintain.ts`

- [ ] **Step 1: Schedule** `renewWatch` daily per mailbox in worker
- [ ] **Step 2: Health check** — expose watch expiry age in `/api/health`
- [ ] **Step 3: Document** in `docs/runbooks/gmail-pubsub.md`
- [ ] **Step 4: Commit** `feat: scheduled Gmail watch renewal`

---

### Task 5: Ingest resilience

**Files:**
- Create: `lib/tickets/domain/subject-ticket-match.ts`, `lib/settings/excluded-senders.ts`
- Modify: `ticket-service.ts` ingest path, `classify.ts`

Subject pattern: `[#PXC-000042]` or `[#PXC-000042]` variants.

- [ ] **Step 1: Unit test** subject matcher
- [ ] **Step 2: Fallback attach** when thread id mismatch — log audit `THREAD_ID_MISMATCH`
- [ ] **Step 3: `SystemSetting` key** `excludedSenders: string[]` — admin UI or seed script
- [ ] **Step 4: Classify** checks excluded list before creating ticket
- [ ] **Step 5: Admin replay page** for FAILED `EmailEvent` using `replayFailedEmailEvents`
- [ ] **Step 6: Commit** `feat: ingest subject match and excluded senders`

---

### Task 6: Worker poll tuning + phase gate

- [ ] **Step 1: Default** `WORKER_POLL_MS=1000` in `.env.example` for production guidance
- [ ] **Step 2: Run** `pnpm release:check`
- [ ] **Step 3: Commit** `chore: production worker defaults and phase 4 docs`

---

## Phase 4 exit criteria

- Redis-backed queues in prod compose
- Attachments quarantine → scan → download when MinIO+ClamAV configured
- Gmail watches renewed
- Subject fallback + excluded senders + failed event replay
- `pnpm release:check` PASS
