# Dual real Gmail OAuth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect both CS mailboxes with Gmail OAuth, `users.watch`, `history.list`, and daily watch renewal, keeping `FakeGmailAdapter` when env tokens are absent.

**Architecture:** Fill the existing `GmailAdapter` seam with `RealGmailAdapter` (`googleapis` + refresh tokens in env). Factory selects real vs fake by mailbox address. CLI `gmail:auth` does first watch and cursor. Worker renews watch and runs a 60s `history.list` fallback. Webhook verifies Pub/Sub OIDC signatures.

**Tech Stack:** `googleapis`, `google-auth-library`, existing Prisma `EmailMailbox` / `EmailSyncCursor`, in-process worker, Vitest.

## Global Constraints

- Never log mail bodies or OAuth tokens (CLI may print a refresh token once for `.env`).
- No historical backfill. First watch `historyId` is the start cursor.
- Renewing watch must not advance an existing `historyId`.
- `gmail.readonly` + `gmail.send` only. No Admin OAuth UI. No tokens in Postgres.
- Do not rename leftover identifiers (`pixofix_cs_ops`, `support@pixofix.test`).
- `pnpm release:check` after the last task. No live Gmail in CI.

## Files

- Create: `lib/gmail/credentials.ts`, `lib/gmail/parse-message.ts`, `lib/gmail/real.ts`, `lib/gmail/watch.ts`, `lib/gmail/maintain.ts`, `lib/gmail/connect.ts`
- Create: `scripts/gmail-auth.ts`
- Create: `tests/unit/gmail-credentials.test.ts`, `tests/unit/gmail-parse-message.test.ts`, `tests/unit/gmail-real-adapter.test.ts`, `tests/unit/gmail-watch.test.ts`
- Modify: `lib/gmail/adapter-factory.ts`, `lib/gmail/verify-push.ts`, `lib/jobs/processors.ts`, `worker.ts`, `app/(protected)/tickets/actions.ts`, `app/api/webhooks/gmail/route.ts`
- Modify: `package.json`, `.env.example`, `infra/compose.prod.yml`
- Modify: `docs/runbooks/gmail-pubsub.md`, `docs/runbooks/mailbox-reconnect.md`, `AGENTS.md`, Support Desk spec status

---

### Task 1: Credentials and factory selection

**Files:**
- Create: `lib/gmail/credentials.ts`
- Modify: `lib/gmail/adapter-factory.ts`
- Test: `tests/unit/gmail-credentials.test.ts`

**Interfaces:**
- Produces:
  - `GmailMailboxRef = { id: string; address: string }`
  - `GmailOAuthCredentials = { clientId: string; clientSecret: string; refreshToken: string; topicName: string }`
  - `readGmailEnv(env?: NodeJS.ProcessEnv): GmailEnv`
  - `gmailCredentialsForAddress(address: string, env?: NodeJS.ProcessEnv): GmailOAuthCredentials | null`
  - `hasGmailCredentials(address: string, env?: NodeJS.ProcessEnv): boolean`
  - `getGmailAdapter(mailbox: GmailMailboxRef): GmailAdapter`

- [ ] **Step 1: Write the failing test** — missing tokens → null; Client/Portal address maps to the matching refresh token; unknown address with only client token → null if not matching either configured address (non-portal addresses use the client token **only** when they equal `GMAIL_CLIENT_MAIL_ADDRESS`, default `support@pixofix.com`).

- [ ] **Step 2: Implement `credentials.ts` and switch the factory** — real adapter construction comes in Task 3; factory may still return Fake until then if `RealGmailAdapter` is missing. After Task 3, factory returns Real when credentials exist.

- [ ] **Step 3: Run `pnpm test tests/unit/gmail-credentials.test.ts`**

---

### Task 2: MIME parse, history 404, watch helpers

**Files:**
- Create: `lib/gmail/parse-message.ts`, `lib/gmail/watch.ts`
- Test: `tests/unit/gmail-parse-message.test.ts`, `tests/unit/gmail-watch.test.ts`

**Interfaces:**
- `parseGmailApiMessage(message: GmailApiMessage): GmailMessage`
- `isInvalidHistoryError(error: unknown): boolean` — HTTP 404
- `watchRenewalDue(expiry: Date | null, now: Date, leadMs?: number): boolean` — due when null or `expiry - now <= 24h`
- `nextCursorAfterWatch({ existingHistoryId, watch }): { historyId, watchExpiry }` — keep existing historyId when present

- [ ] **Step 1: Failing tests** for plain + multipart parse, From `Name <email>`, attachment with inline data, 404 detection, watch due, cursor keep-vs-seed.

- [ ] **Step 2: Implement helpers**

- [ ] **Step 3: Run the two unit files**

---

### Task 3: RealGmailAdapter

**Files:**
- Create: `lib/gmail/real.ts`
- Modify: `lib/gmail/adapter-factory.ts`, `lib/jobs/processors.ts`, `app/(protected)/tickets/actions.ts`
- Test: `tests/unit/gmail-real-adapter.test.ts`
- Dependency: `pnpm add googleapis google-auth-library`

**Interfaces:**
- `GmailApi` injectable client used by `RealGmailAdapter`
- `RealGmailAdapter implements GmailAdapter`
- Constructor `{ credentials: GmailOAuthCredentials; api?: GmailApi }`

- [ ] **Step 1: Failing tests** with a fake `GmailApi`: listHistory maps messageAdded; paginate; 404 → requiresFullSync; getMessage uses parser; sendReply sends raw + threadId; renewWatch reads topic.

- [ ] **Step 2: Implement adapter + factory + call sites** (`processGmailSyncJob` loads mailbox address; `replyToTicketAction` passes `{ id: ticket.mailboxId, address: ticket.mailbox.address }`).

- [ ] **Step 3: Run unit tests including existing `gmail-push`**

---

### Task 4: Push signature, worker maintain, CLI connect

**Files:**
- Modify: `lib/gmail/verify-push.ts`, `app/api/webhooks/gmail/route.ts`, `lib/jobs/processors.ts`, `worker.ts`
- Create: `lib/gmail/maintain.ts`, `lib/gmail/connect.ts`, `scripts/gmail-auth.ts`
- Modify: `package.json` (`gmail:auth`)
- Test: extend `tests/unit/gmail-push.test.ts`; `tests/integration/gmail-sync.test.ts` maintain cursor

**Interfaces:**
- `authenticateGmailPush({ authorizationHeader, expectedAudience, expectedIssuer, verifySignature? })`
- Default `verifySignature` uses `OAuth2Client.verifyIdToken`
- `maintainGmailMailboxes(prisma, options?)`
- `connectMailbox(prisma, { address, googleUserId, adapter })` — upsert mailbox + cursor from `renewWatch` using `nextCursorAfterWatch`
- `parseGmailAuthPurpose(argv: string[]): "CLIENT" | "PORTAL"`

- [ ] **Step 1: Tests** — signature stub false → unauthorized; stub true + valid claims → ok; maintain with Fake adapter and `shouldMaintain: () => true` writes watchExpiry without moving historyId; connectMailbox seeds historyId from watch when cursor missing.

- [ ] **Step 2: Implement**

- [ ] **Step 3: Run unit + `pnpm test:integration tests/integration/gmail-sync.test.ts`**

---

### Task 5: Docs and env plumbing

**Files:** `.env.example`, `infra/compose.prod.yml`, `docs/runbooks/gmail-pubsub.md`, `docs/runbooks/mailbox-reconnect.md`, `AGENTS.md`, Support Desk spec status, this spec status

- [ ] **Step 1: Document GCP** (Gmail API, Desktop OAuth client, one topic, OIDC push, Portal mailbox as test user), `pnpm gmail:auth`, worker env vars on **app and worker**.
- [ ] **Step 2: Remove known-gap line** that the factory always returns Fake.
- [ ] **Step 3: `pnpm release:check`**
