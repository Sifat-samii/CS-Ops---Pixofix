# Internal Messages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship `/workspace/messages` as a native Slack-like text workspace (company-wide channels + 1:1 DMs, threads, quotes, mentions, attachments, forward, reactions, search, unread) without touching Support Desk or `TicketMessage`.

**Architecture:** Pure domain in `lib/messages/domain`. All reads/writes go through `lib/messages/server/message-service.ts` (membership is the ACL). The page is a client workspace that polls a cursor sync API; mutations are server actions. Prisma `Conversation*` models are additive.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, existing `ObjectStore` + antivirus, Vitest, Playwright. No WebSockets, SSE, or Redis.

## Global Constraints

- Spec: [docs/superpowers/specs/2026-08-22-internal-messages-design.md](../specs/2026-08-22-internal-messages-design.md)
- Roles remain `ADMIN` and `CS_EXECUTIVE` only. Server authorization; hiding UI is not authorization.
- Product words: **Messages**, **Channel**, **Direct message**, **Thread**, **Quote**, **Forward**, **Mention**, `@all`. Never **Chat**, **Internal note**, `@channel` / `@here` / `@everyone`.
- Do not reuse `TicketMessage`, ticket `Attachment`, or `Notification`.
- Do not `router.refresh()` the Messages workspace. Desk 5s refresh stays on Support Desk / tickets / assignment.
- Admin must not read another pair’s DM.
- Never log message bodies, tokens, signed URLs, or file bytes.
- `pnpm release:check` after the last task.

## Correctness invariants (do not violate)

1. **Membership is ACL.** Every list/send/edit/delete/react/search/download loads `ConversationMember` for `(conversationId, actor.id)` first. Missing row → `MESSAGES_ERRORS.NOT_MEMBER` (same copy as not found; do not leak that the conversation exists).
2. **Tombstone, never hard-delete.** `deletedAt` set, `body` `""`, attachments hidden. Threads/quotes/forwards keep their ids.
3. **Scan-then-insert.** A message with files is created only after every file is `CLEAN`. Infected/failed → throw, no row.
4. **Cursor includes mutations.** Sync returns new `createdAt` **and** `updatedAt` after the cursor so edits, tombstones, and reactions appear without a full reload.
5. **Poll never wipes.** Failed fetch keeps the last good timeline and shows retry.
6. **Deep link.** Page URL is `/workspace/messages?c=<conversationId>&m=<messageId>`. If `m` is a thread reply, open the thread pane on `parentId`.
7. **`/workspace/messages` must not hit ComingLater.** Handle `section === "messages"` in the workspace page **before** the support-desk/tickets fallback.
8. **`@all` only on channel roots.** Ignore in DMs and in thread replies (`parentId` set).
9. **Unread is createdAt-only.** Edits/reactions do not bump unread. Own messages do not unread the author.

## Files

- Create: `lib/messages/domain/errors.ts`, `names.ts`, `pairs.ts`, `mentions.ts`, `unread.ts`, `index.ts`
- Create: `lib/messages/server/message-service.ts`, `presenters.ts`, `attachments.ts`
- Create: `app/(protected)/messages/actions.ts`
- Create: `app/api/messages/sync/route.ts`, `app/api/messages/rail/route.ts`, `app/api/messages/unread-count/route.ts`
- Create: `app/components/messages-workspace.tsx`, `messages-rail.tsx`, `messages-timeline.tsx`, `messages-composer.tsx`, `messages-thread.tsx`, `messages-search.tsx`, `messages-forward.tsx`, `messages-unread-badge.tsx`
- Create: `tests/unit/messages-domain.test.ts`
- Create: `tests/integration/messages.test.ts`
- Create: `tests/e2e/messages.spec.ts`
- Create: `prisma/migrations/20260822060000_internal_messages/migration.sql`
- Modify: `prisma/schema.prisma` (`User` relations + new models/enums)
- Modify: `lib/auth/authorization.ts`, `tests/unit/authorization.test.ts`
- Modify: `lib/team/server/team-service.ts` (`setTeamAccountStatus` → add to open channels)
- Modify: `scripts/activate-all-users.ts`, `scripts/bootstrap-admin.ts` (same hook)
- Modify: `app/(protected)/workspace/[section]/page.tsx`
- Modify: `app/components/app-shell.tsx`, `app/(protected)/layout.tsx`
- Modify: `AGENTS.md`, spec status after ship

## Service API (lock names here; later tasks must match)

Actor: `{ id: string; role: "ADMIN" | "CS_EXECUTIVE" }`

```ts
createChannel(prisma, { actor, name, topic? }): Promise<ConversationRecord>
archiveChannel(prisma, { actor, conversationId }): Promise<ConversationRecord>
openDirectMessage(prisma, { actor, otherUserId }): Promise<ConversationRecord>
addActiveUserToOpenChannels(prisma, userId): Promise<void>
listRail(prisma, { actor }): Promise<RailItem[]>
listPeople(prisma, { actor }): Promise<PersonOption[]>
sendMessage(prisma, store, scanner, {
  actor, conversationId, body,
  parentId?, quotedMessageId?,
  files?: Array<{ fileName: string; mimeType: string; body: Buffer }>,
  mentionedUserIds?: string[],
}): Promise<MessageRecord>
editMessage(prisma, { actor, messageId, body }): Promise<MessageRecord>
deleteMessage(prisma, { actor, messageId }): Promise<MessageRecord>
toggleReaction(prisma, { actor, messageId, emoji }): Promise<MessageRecord>
forwardMessage(prisma, { actor, messageId, destinationConversationId?, destinationUserId?, note? }): Promise<MessageRecord>
markRead(prisma, { actor, conversationId }): Promise<void>
searchMessages(prisma, { actor, query }): Promise<SearchHit[]>
syncConversation(prisma, { actor, conversationId, afterUpdatedAt, afterId }): Promise<SyncPayload>
unreadCount(prisma, { actor }): Promise<number>
signedMessageDownloadUrl(prisma, store, { actor, attachmentId }): Promise<string>
```

`destinationUserId` on forward finds/creates the DM then posts. `destinationConversationId` posts into that conversation. Exactly one of those two is required.

---

### Task 1: Domain helpers

**Files:**
- Create: `lib/messages/domain/errors.ts`, `names.ts`, `pairs.ts`, `mentions.ts`, `unread.ts`, `index.ts`
- Test: `tests/unit/messages-domain.test.ts`

**Interfaces:**
- `MESSAGES_ERRORS` string constants (user-facing)
- `normalizeChannelName(raw: string): string` — throws `INVALID_NAME` / `NAME_TOO_SHORT`
- `sortPair(a: string, b: string): { userIdLow: string; userIdHigh: string }` — throws `INVALID_DM` if `a === b`
- `parseMentions(input: { body: string; members: Array<{ id: string; name: string; employeeId: string }>; allowAll: boolean }): { mentionAll: boolean; userIds: string[] }`
- `isConversationUnread(input: { lastReadAt: Date | null; otherCreatedAt: Date | null }): boolean`
- `MAX_MESSAGE_CHARS = 8000`

- [ ] **Step 1: Write the failing unit tests** in `tests/unit/messages-domain.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  MAX_MESSAGE_CHARS,
  isConversationUnread,
  normalizeChannelName,
  parseMentions,
  sortPair,
} from "../../lib/messages/domain";

describe("channel names", () => {
  it("normalizes and rejects bad names", () => {
    expect(normalizeChannelName(" Shift Handoff ")).toBe("shift-handoff");
    expect(normalizeChannelName("Shift_Handoff")).toBe("shift-handoff");
    expect(() => normalizeChannelName("x")).toThrow(/2–80/);
    expect(() => normalizeChannelName("Hello!")).toThrow(/letters, numbers, and hyphens/);
  });
});

describe("DM pairs", () => {
  it("sorts ids and rejects self", () => {
    expect(sortPair("b", "a")).toEqual({ userIdLow: "a", userIdHigh: "b" });
    expect(() => sortPair("a", "a")).toThrow(/yourself/);
  });
});

describe("mentions", () => {
  const members = [
    { id: "u1", name: "Ada Admin", employeeId: "1001" },
    { id: "u2", name: "Eli Exec", employeeId: "2061" },
  ];
  it("parses @all only when allowed", () => {
    expect(parseMentions({ body: "hello @all", members, allowAll: true }).mentionAll).toBe(true);
    expect(parseMentions({ body: "hello @all", members, allowAll: false }).mentionAll).toBe(false);
  });
  it("matches employeeId and name, leaves unmatched tokens", () => {
    const parsed = parseMentions({ body: "see @2061 and @nobody", members, allowAll: false });
    expect(parsed.userIds).toEqual(["u2"]);
  });
});

describe("unread", () => {
  const t1 = new Date("2026-08-22T04:00:00.000Z");
  const t2 = new Date("2026-08-22T05:00:00.000Z");
  it("is unread when lastReadAt is null and there is another person's message", () => {
    expect(isConversationUnread({ lastReadAt: null, otherCreatedAt: t1 })).toBe(true);
  });
  it("is unread only when otherCreatedAt is after lastReadAt", () => {
    expect(isConversationUnread({ lastReadAt: t2, otherCreatedAt: t1 })).toBe(false);
    expect(isConversationUnread({ lastReadAt: t1, otherCreatedAt: t2 })).toBe(true);
  });
});
```

- [ ] **Step 2: Run** `pnpm test tests/unit/messages-domain.test.ts`  
  Expected: FAIL — cannot find module `lib/messages/domain`

- [ ] **Step 3: Implement the six files.** `errors.ts`:

```ts
export const MESSAGES_ERRORS = {
  NOT_ADMIN: "Only an Admin can manage channels.",
  NOT_MEMBER: "That conversation could not be found.",
  NOT_FOUND: "That conversation could not be found.",
  MESSAGE_NOT_FOUND: "That message could not be found.",
  ARCHIVED: "This channel is archived.",
  INVALID_NAME: "Use letters, numbers, and hyphens.",
  NAME_TOO_SHORT: "Channel names must be 2–80 characters.",
  NAME_TAKEN: "A channel with that name already exists.",
  INVALID_DM: "You cannot message yourself.",
  PERSON_NOT_FOUND: "That person could not be found.",
  BODY_REQUIRED: "Write a message or attach a file.",
  BODY_TOO_LONG: "Messages can be at most 8000 characters.",
  THREAD_NOT_ALLOWED: "Threads are only in channels.",
  THREAD_PARENT: "Reply in the existing thread.",
  QUOTE_MISMATCH: "Quoted messages must be in this conversation.",
  FORWARD_TARGET: "Choose a channel or a person to forward to.",
  CANNOT_EDIT: "You can only edit your own messages.",
  CANNOT_DELETE: "You cannot delete that message.",
  ATTACHMENT: "That file could not be attached.",
  DOWNLOAD: "Attachment is not available for download.",
} as const;

export const MAX_MESSAGE_CHARS = 8000;
```

`names.ts`: trim, lowercase, replace `/[\s_]+/g` with `-`, strip leading/trailing hyphens, require `/^[a-z0-9]+(-[a-z0-9]+)*$/`, length 2–80.

`mentions.ts`: tokenize with `/(^|\s)@([a-zA-Z0-9._-]+)/g`. Token `all` (case-insensitive) sets `mentionAll` only if `allowAll`. Else match `employeeId` exact or `name` case-insensitive unique; skip ambiguous names.

`unread.ts`: `otherCreatedAt != null && (lastReadAt == null || otherCreatedAt > lastReadAt)`.

- [ ] **Step 4: Re-run the unit file** — Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/messages/domain tests/unit/messages-domain.test.ts
git commit -m "feat: add Messages domain helpers for names, DMs, and mentions"
```

---

### Task 2: Prisma schema and migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260822060000_internal_messages/migration.sql`

**Interfaces:** models `Conversation`, `ConversationMember`, `DirectPair`, `ConversationMessage`, `ConversationMention`, `ConversationReaction`, `ConversationAttachment`. Enums `ConversationType` (`CHANNEL` | `DIRECT`), `ConversationMentionKind` (`USER` | `ALL`). Reuse `AttachmentScanStatus`.

- [ ] **Step 1: Add enums and models to `schema.prisma`.** On `User` add relations: `createdConversations`, `conversationMembers`, `directPairsLow`, `directPairsHigh`, `conversationMessages`, `conversationMentions`, `conversationReactions`. Do not change `Ticket` / `Attachment`.

```prisma
enum ConversationType {
  CHANNEL
  DIRECT
}

enum ConversationMentionKind {
  USER
  ALL
}

model Conversation {
  id          String           @id @default(cuid())
  type        ConversationType
  name        String?
  topic       String?
  createdById String
  archivedAt  DateTime?
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
  createdBy   User             @relation("ConversationCreator", fields: [createdById], references: [id], onDelete: Restrict)
  members     ConversationMember[]
  directPair  DirectPair?
  messages    ConversationMessage[]

  @@unique([type, name])
  @@index([type, archivedAt])
}

model ConversationMember {
  id             String       @id @default(cuid())
  conversationId String
  userId         String
  lastReadAt     DateTime?
  lastReadMessageId String?
  mentionedAt    DateTime?
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([conversationId, userId])
  @@index([userId, mentionedAt])
}

model DirectPair {
  conversationId String       @id
  userIdLow      String
  userIdHigh     String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  userLow        User         @relation("DirectPairLow", fields: [userIdLow], references: [id], onDelete: Restrict)
  userHigh       User         @relation("DirectPairHigh", fields: [userIdHigh], references: [id], onDelete: Restrict)

  @@unique([userIdLow, userIdHigh])
}

model ConversationMessage {
  id               String   @id @default(cuid())
  conversationId   String
  authorId         String
  body             String   @default("")
  parentId         String?
  quotedMessageId  String?
  forwardedFromId  String?
  editedAt         DateTime?
  deletedAt        DateTime?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  conversation     Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  author           User         @relation(fields: [authorId], references: [id], onDelete: Restrict)
  parent           ConversationMessage?  @relation("MessageThread", fields: [parentId], references: [id], onDelete: Restrict)
  replies          ConversationMessage[] @relation("MessageThread")
  quoted           ConversationMessage?  @relation("MessageQuote", fields: [quotedMessageId], references: [id], onDelete: Restrict)
  quotedBy         ConversationMessage[] @relation("MessageQuote")
  forwardedFrom    ConversationMessage?  @relation("MessageForward", fields: [forwardedFromId], references: [id], onDelete: Restrict)
  forwardedCopies  ConversationMessage[] @relation("MessageForward")
  mentions         ConversationMention[]
  reactions        ConversationReaction[]
  attachments      ConversationAttachment[]

  @@index([conversationId, createdAt])
  @@index([conversationId, parentId, createdAt])
  @@index([conversationId, updatedAt])
}

model ConversationMention {
  id        String                   @id @default(cuid())
  messageId String
  userId    String
  kind      ConversationMentionKind
  message   ConversationMessage      @relation(fields: [messageId], references: [id], onDelete: Cascade)
  user      User                     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([messageId])
  @@index([userId])
}

model ConversationReaction {
  id        String              @id @default(cuid())
  messageId String
  userId    String
  emoji     String
  message   ConversationMessage @relation(fields: [messageId], references: [id], onDelete: Cascade)
  user      User                @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([messageId, userId, emoji])
}

model ConversationAttachment {
  id         String               @id @default(cuid())
  messageId  String
  fileName   String
  mimeType   String
  sizeBytes  Int
  scanStatus AttachmentScanStatus @default(QUARANTINED)
  objectKey  String
  createdAt  DateTime             @default(now())
  message    ConversationMessage  @relation(fields: [messageId], references: [id], onDelete: Cascade)

  @@index([messageId, scanStatus])
}
```

`@@unique([type, name])` allows many DMs with `name = null` on PostgreSQL (nulls distinct). Channels must set `name`.

- [ ] **Step 2: Write `migration.sql`** matching the models (enums, tables, FKs, unique indexes). Keep SQL explicit; do not use `prisma migrate dev` against the app DB from a mixed working tree if that would apply unrelated schema. Prefer hand-written SQL in that folder like other migrations.

- [ ] **Step 3: Run** `pnpm prisma:validate` then `pnpm prisma:generate`  
  Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20260822060000_internal_messages
git commit -m "feat: add Conversation schema for Internal Messages"
```

---

### Task 3: Route ACL and nav

**Files:**
- Modify: `lib/auth/authorization.ts` — `ROUTE_ROLES["/workspace/messages"] = BOTH_ROLES`; insert `{ href: "/workspace/messages", label: "Messages" }` immediately after Support Desk in `ADMIN_WORKSPACE` and `EXECUTIVE_WORKSPACE`
- Modify: `tests/unit/authorization.test.ts` — add `/workspace/messages` to `shared`; expect `"Messages"` after `"Support Desk"` in both nav arrays
- Modify: `app/components/app-shell.tsx` — `NAV_ICONS["/workspace/messages"] = MessageSquare` (import from `lucide-react`)

**Interfaces:** `requiredRolesForPath("/workspace/messages")` → both roles. `postLoginPath` unchanged.

- [ ] **Step 1: Extend the failing authorization tests** (shared path + nav label order).

- [ ] **Step 2: Run** `pnpm test tests/unit/authorization.test.ts` — Expected: FAIL on Messages label / path

- [ ] **Step 3: Update `authorization.ts` and the shell icon map**

- [ ] **Step 4: Re-run the unit file** — Expected: PASS

- [ ] **Step 5: Commit** `fix: register Messages workspace nav and route roles`

---

### Task 4: Channels, DMs, and activation membership

**Files:**
- Create: `lib/messages/server/message-service.ts` (membership functions only in this task)
- Modify: `lib/team/server/team-service.ts` — after a successful transition **to** `ACTIVE`, call `addActiveUserToOpenChannels`
- Modify: `scripts/activate-all-users.ts` and `scripts/bootstrap-admin.ts` — same call after setting `ACTIVE`
- Test: `tests/integration/messages.test.ts`

**Interfaces:**
- `assertMember(prisma, conversationId, userId)` 
- `createChannel`, `archiveChannel`, `openDirectMessage`, `addActiveUserToOpenChannels`, `listRail`, `listPeople`

`createChannel`: `require actor.role === "ADMIN"` else `NOT_ADMIN`. Normalize name. Unique check → `NAME_TAKEN`. Transaction: insert `Conversation` `CHANNEL`, insert `ConversationMember` for every `accountStatus: ACTIVE` user, `auditLog` action `MESSAGES_CHANNEL_CREATED` (`targetId: actor.id`, details `{ conversationId, name }`).

`archiveChannel`: Admin only. Set `archivedAt = now()`. Audit `MESSAGES_CHANNEL_ARCHIVED`.

`openDirectMessage`: other user must exist and be `ACTIVE`, not self. `sortPair`. Find `DirectPair` or create `Conversation DIRECT` + two members + `DirectPair`.

`listPeople`: ACTIVE users except actor, `{ id, name, employeeId }`, name sort.

`listRail`: conversations where actor is a member. Split channels (non-archived, then archived) and DMs. Each item: `{ id, type, title, archived, unread, mentioned, lastActivityAt }`. Title for channel is `#name`; for DM is the other member’s `name`. `unread` uses latest **other** non-tombstone message `createdAt` vs `lastReadAt`. `mentioned` is `mentionedAt != null`.

- [ ] **Step 1: Write failing integration tests** (PGliteBridge pattern from `tests/integration/attachments.test.ts`):
  - Executive `createChannel` throws `NOT_ADMIN`
  - Admin create auto-adds all ACTIVE users (not `PENDING_ACTIVATION`)
  - Duplicate name throws `NAME_TAKEN`
  - Archive then `archivedAt` set
  - `openDirectMessage` is idempotent for the same pair
  - Self DM throws
  - Activate pending user → member of existing open channels only (not archived, not DMs)
  - Admin `listRail` does **not** include a DM between two executives

Seed helper in the test file: `seedPeople(prisma)` creates admin `A1`, executives `E1` `E2`, and pending `P1`.

- [ ] **Step 2: Run** `pnpm test:integration tests/integration/messages.test.ts` — Expected: FAIL (module missing)

- [ ] **Step 3: Implement membership functions + activation hook**

- [ ] **Step 4: Re-run integration file** — Expected: those cases PASS

- [ ] **Step 5: Commit** `feat: add Messages channels, DMs, and auto-membership`

---

### Task 5: Send, threads, quotes, edit, delete, mentions, unread

**Files:**
- Modify: `lib/messages/server/message-service.ts`
- Modify: `tests/integration/messages.test.ts`

**Interfaces:** `sendMessage` (no files yet), `editMessage`, `deleteMessage`, `markRead`

`sendMessage` rules (in this order):

1. `assertMember`. If channel and `archivedAt` → `ARCHIVED`.
2. Trim `body`. If empty → `BODY_REQUIRED`. If length > 8000 → `BODY_TOO_LONG`.
3. If `parentId`: conversation must be `CHANNEL`; parent must exist in this conversation; parent.`parentId` must be null; else `THREAD_PARENT` / `THREAD_NOT_ALLOWED`.
4. If `quotedMessageId`: original.`conversationId` must match; else `QUOTE_MISMATCH`.
5. `allowAll = conversation.type === "CHANNEL" && !parentId`.
6. Parse mentions; union with `mentionedUserIds` filtered to members excluding author.
7. Insert message. For each mentioned user: `ConversationMention` + set `mentionedAt = now()` on their member row (not the author).
8. Author’s `lastReadAt = now()`, `lastReadMessageId = message.id`.

`editMessage`: author only, not deleted, conversation not archived. Re-parse mentions on new body (same allowAll rule from message parent/type). Set `editedAt`.

`deleteMessage`: author or `ADMIN`; not already deleted; conversation not archived. Set `deletedAt`, `body = ""`. If Admin deleting someone else’s message, `auditLog` `MESSAGES_MESSAGE_DELETED` `targetId: authorId`.

`markRead`: member; set `lastReadAt`, `lastReadMessageId` to latest message, clear `mentionedAt`.

- [ ] **Step 1: Failing tests**
  - Send in channel; E1 sees unread; author does not
  - `@all` notifies every member except author; `@2061` notifies that user
  - `@all` in a thread reply creates **no** ALL mentions
  - `@all` in a DM creates **no** ALL mentions
  - Thread reply on a DM throws `THREAD_NOT_ALLOWED`
  - Thread reply to a reply throws `THREAD_PARENT`
  - Quote from another conversation throws
  - Edit by non-author throws; edit sets `editedAt`
  - Delete by author tombstones; Admin can tombstone E1’s message
  - Send into archived channel throws
  - `markRead` clears unread and `mentionedAt`

- [ ] **Step 2: Implement send/edit/delete/markRead**

- [ ] **Step 3: Re-run integration tests** — PASS

- [ ] **Step 4: Commit** `feat: send, thread, quote, edit, and tombstone Messages`

---

### Task 6: Attachments, reactions, forward, search, sync

**Files:**
- Create: `lib/messages/server/attachments.ts`
- Modify: `lib/messages/server/message-service.ts`
- Modify: `tests/integration/messages.test.ts`

**Interfaces:**

`ingestConversationAttachment(prisma, store, scanner, { conversationId, messageId, fileName, mimeType, body })`:
- `validateAttachmentMeta` from `lib/attachments/pipeline.ts`
- key `messages/${conversationId}/${randomUUID()}`
- quarantine → scan → move if CLEAN
- insert `ConversationAttachment` (sanitize fileName like ticket pipeline)

`sendMessage` with `files`: scan **all** files first into memory results; if any not CLEAN, throw `ATTACHMENT` and do not create the message. Then create message + attachment rows in one transaction.

`signedMessageDownloadUrl`: load attachment → message → conversation; `assertMember`; `scanStatus === CLEAN` else `DOWNLOAD`. 60s signed URL. **Do not** use ticket assignee rules. Admin still needs membership (so Admin cannot download from someone else’s DM).

`toggleReaction`: member, not archived, message not tombstoned. If row exists, delete; else create. Touch `message.updatedAt`.

`forwardMessage`: load source (member of source). Resolve dest via `destinationConversationId` or `openDirectMessage`. Dest not archived. Create new root message: `body = note` (may be empty if source has CLEAN files or original body to show — if note empty and no files, copy a one-line attribution only is not enough; require note **or** at least one CLEAN source attachment **or** non-empty source body). Set `forwardedFromId`. Copy CLEAN attachment rows with the **same** `objectKey` (no re-scan). Mentions parse on `note` only, `allowAll` per dest type.

`searchMessages`: `query.trim()` length ≥ 1; `deletedAt: null`; `body` contains query case-insensitive (`mode: "insensitive"`); `conversation.members` some `userId: actor.id`. Return `{ conversationId, messageId, parentId, snippet, conversationTitle }[]` max 50, newest first.

`syncConversation`: `assertMember`. Return messages where `createdAt > afterUpdatedAt OR updatedAt > afterUpdatedAt OR (updatedAt = afterUpdatedAt AND id > afterId)`, include author `{ name, employeeId }`, attachments, reactions (grouped), mentions, `replyCount` for roots (`parentId` null). Also return viewer member `{ lastReadAt, mentionedAt }`.

`unreadCount`: count rail items with `unread === true`.

- [ ] **Step 1: Failing tests**
  - CLEAN pdf attaches and assignee-of-a-ticket who is **not** a member cannot download (create E3 outside the DM)
  - INFECTED file → no `ConversationMessage` row
  - Toggle reaction twice removes it
  - Forward to E2 DM copies objectKey; Admin not in that DM cannot search the forwarded body
  - Search finds channel text for both members; Admin search does not find E1↔E2 DM
  - Sync after edit returns the edited message when cursor is the original `createdAt`
  - `unreadCount` is 1 after E2 sends to a channel E1 has not opened

- [ ] **Step 2: Implement attachments + remaining service methods**

- [ ] **Step 3: Re-run** `pnpm test:integration tests/integration/messages.test.ts` — PASS

- [ ] **Step 4: Commit** `feat: add Messages attachments, reactions, forward, search, and sync`

---

### Task 7: Presenters, server actions, and poll routes

**Files:**
- Create: `lib/messages/server/presenters.ts`
- Create: `app/(protected)/messages/actions.ts`
- Create: `app/api/messages/sync/route.ts`, `rail/route.ts`, `unread-count/route.ts`
- Modify: `app/(protected)/workspace/[section]/page.tsx`

**Interfaces (JSON shapes the UI will bind to):**

```ts
type MessageView = {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  authorEmployeeId: string;
  body: string;
  parentId: string | null;
  quoted: { id: string; authorName: string; body: string; deleted: boolean } | null;
  forwardedFromId: string | null;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
  replyCount: number;
  reactions: Array<{ emoji: string; count: number; mine: boolean }>;
  attachments: Array<{ id: string; fileName: string; mimeType: string; sizeBytes: number }>;
};

type RailView = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
};

type SyncView = {
  messages: MessageView[];
  lastReadAt: string | null;
  mentioned: boolean;
};
```

Tombstone `body` in the view is always `""`; UI shows **This message was deleted**. Quote `body` is `""` and `deleted: true` when the original is tombstoned.

Actions (`"use server"`), each `requireUser()` then service call, return `{ error?: string }` or `{ error?: string; conversationId?: string; messageId?: string }`. Safe `error` = `error instanceof Error ? error.message : "The request could not be completed."` Map `AuthorizationError` via existing redirect behavior (do not catch it). **Do not** `revalidatePath` the whole app on send; the client poll reconciles. `createChannelAction` / `archiveChannelAction` use `requireRole(["ADMIN"])`.

File upload: `sendMessageAction` reads `formData.getAll("files")` as `File`, `arrayBuffer()` → `Buffer`. Cap each with existing 25 MB helper.

Routes: `requireUser()`; `GET` JSON. `sync` requires `conversationId`, `afterUpdatedAt`, `afterId` (empty afterId means start). `rail` returns `RailView[]`. `unread-count` returns `{ count: number }`. On `AuthorizationError` redirect is fine; on `MESSAGES_ERRORS.NOT_MEMBER` return 404 JSON `{ error }` without revealing.

Workspace page: **before** the ComingLater branch:

```tsx
if (section === "messages") {
  const rail = await listRail(prisma, { actor: user });
  const people = await listPeople(prisma, { actor: user });
  return (
    <MessagesWorkspace
      canManageChannels={user.role === "ADMIN"}
      initialConversationId={query.c}
      initialMessageId={query.m}
      people={people}
      rail={rail}
      viewer={{ id: user.id, name: user.name, employeeId: user.employeeId, role: user.role }}
    />
  );
}
```

Add `"messages": "Messages"` to `TITLES` (unused if we return early).

- [ ] **Step 1: Implement presenters + actions + three GET routes + page branch**

- [ ] **Step 2: Run** `pnpm typecheck` — Expected: PASS once Task 8 stub exports `MessagesWorkspace` **or** implement the workspace component in this task as a thin shell (rail list + placeholder timeline) so typecheck passes. Prefer a compiling shell with loading/empty states here, full interactivity in Task 8.

Thin shell must include: empty **No channels yet** / **Start a direct message**; Admin **New channel** form posting `createChannelAction`; people picker posting `openDirectMessageAction` then `router.replace(?c=id)`.

- [ ] **Step 3: Commit** `feat: wire Messages actions, sync routes, and workspace page`

---

### Task 8: Messages UI (the product)

**Files:**
- Create/modify: `app/components/messages-workspace.tsx`, `messages-rail.tsx`, `messages-timeline.tsx`, `messages-composer.tsx`, `messages-thread.tsx`, `messages-search.tsx`, `messages-forward.tsx`

**Layout:** `grid` three columns: rail `16rem`, timeline `minmax(0,1fr)`, thread `20rem` only when `threadRootId` is set. Channel conversations only.

**State machine in `MessagesWorkspace` (client):**

- `rail` from props; poll `GET /api/messages/rail` every **5s**. On failure, keep rail, set `railError`.
- Selected `c` from URL. If missing, select first unread else first channel else first DM (do not loop-replace if none).
- Open conversation: `markReadAction`; poll `GET /api/messages/sync?...` every **1s**. Merge by id. On failure, set `syncError`, **do not** `setMessages([])`.
- `threadRootId`: set when user clicks reply count / Reply in thread, or when `m` is a child.
- Composer: Enter send, Shift+Enter newline, disable while pending, keep draft on error. `@` typeahead from `people` (channels: plus `@all`). Six-plus channel members + `@all` → `window.confirm("Notify everyone in this channel?")`.
- Attach: `<input type="file" multiple>` + `onDrop`. Preview local names until send returns.
- Message hover actions: Reply in thread (channel roots and thread pane), Quote, Forward, Edit (author), Delete (author or Admin). Reactions: compact Unicode set `["👍","👎","✅","👀","🎉","❤️"]` plus a text input for one more emoji character; click toggles `toggleReactionAction`.
- Quote sets `quotedMessageId` on the composer (chip with snippet + clear).
- Forward opens modal: destination select (channels + people), optional note, submit `forwardMessageAction`.
- Search: header input, debounce 300ms, `searchMessagesAction` or a small GET later; v1 may use a server action `searchMessagesAction` returning hits. Click hit → `router.replace(?c=&m=)` and highlight.
- Auto-link `https?://\S+` in body with `rel="noreferrer"` `target="_blank"`.
- Date separators when the calendar day in `Asia/Dhaka` changes.
- Scroll: if user is near bottom, stick to bottom on new messages; otherwise show **New messages** jump button (do not yank scroll).
- Loading skeletons that match pane width. Disabled buttons use existing `pending-button` patterns.

Do not use `DeskRefresh`.

- [ ] **Step 1: Implement the components with the states above**

- [ ] **Step 2: `pnpm typecheck` and `pnpm lint`** — PASS

- [ ] **Step 3: Commit** `feat: add Messages workspace UI with poll, threads, and composer`

---

### Task 9: Nav unread badge, e2e, docs, release check

**Files:**
- Create: `app/components/messages-unread-badge.tsx`
- Modify: `app/(protected)/layout.tsx` — pass `messagesUnreadCount={await unreadCount(prisma, { actor: user })}` (catch → `0`, never fail the shell)
- Modify: `app/components/app-shell.tsx` — `SidebarContent` shows the badge on `/workspace/messages` when count > 0 (`aria-label` `${count} unread conversations`)
- Create: `tests/e2e/messages.spec.ts`
- Modify: spec `Implementation status` → shipped list; `AGENTS.md` Messages bullet from “not shipped” to the live paths

**Unread live update on other pages:** client `MessagesUnreadBadge` also polls `GET /api/messages/unread-count` every **10s** and overrides the SSR count. Failure keeps last count.

- [ ] **Step 1: Wire badge**

- [ ] **Step 2: E2E** (serial, reuse `signIn` from `tests/e2e/workspace.spec.ts`):

```ts
test("Admin creates a channel, executives DM, mention and unread work", async ({ page, context }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.getByRole("link", { name: "Messages" }).click();
  await expect(page).toHaveURL(/\/workspace\/messages/);
  await page.getByRole("button", { name: "New channel" }).click();
  await page.getByLabel("Channel name").fill("shift-handoff");
  await page.getByRole("button", { name: "Create channel" }).click();
  await expect(page.getByText("#shift-handoff")).toBeVisible();
  await page.getByPlaceholder("Write a message").fill("Standup in 10 @all");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Standup in 10")).toBeVisible();

  const execPage = await context.newPage();
  await signIn(execPage, E2E_EXECUTIVE_EMPLOYEE_ID);
  await expect(execPage.getByRole("link", { name: /Messages/ })).toBeVisible();
  await execPage.getByRole("link", { name: /Messages/ }).click();
  await expect(execPage.getByText("#shift-handoff")).toBeVisible();
  await execPage.getByRole("button", { name: "New message" }).click();
  await execPage.getByRole("option", { name: /E2E Admin|Admin/ }).first().click();
  await execPage.getByPlaceholder("Write a message").fill("Need cover tonight");
  await execPage.getByRole("button", { name: "Send" }).click();
  await expect(execPage.getByText("Need cover tonight")).toBeVisible();
});
```

Adjust person option to the real e2e admin display name from `tests/e2e/test-server.ts`. Assert Messages nav is visible for both roles. Do not assert WebSocket. If `@all` confirm dialog appears (6+ members in e2e DB), `page.on("dialog", d => d.accept())`.

- [ ] **Step 3: Run** `pnpm test:e2e tests/e2e/messages.spec.ts`

- [ ] **Step 4: Update spec status + AGENTS.md known gaps** (remove “not shipped”; keep isolation notes)

- [ ] **Step 5: Run** `pnpm release:check` — Expected: PASS

- [ ] **Step 6: Commit** `feat: ship Messages unread badge, e2e, and docs`

---

## Spec coverage checklist

| Spec section | Task |
| --- | --- |
| Route `/workspace/messages`, both roles, nav after Support Desk | 3, 7 |
| Not post-login, bell unwired, not ComingLater | 3, 7, 9 |
| Channel Admin create/archive, auto-members, activate hook | 4 |
| 1:1 DM, no group, no self | 1, 4 |
| Threads in channels, quotes, no also-send-to-channel | 5, 8 |
| `@user` / `@all` (roots only), confirm at 6+ | 1, 5, 8 |
| Unread + mention badge + nav count | 4, 5, 9 |
| Edit author, delete author/Admin tombstone | 5 |
| Reactions Unicode | 6, 8 |
| Forward + CLEAN objectKey reuse | 6, 8 |
| Attachments 25MB MIME scan-first | 6, 7 |
| Search membership ACL, Admin not in others’ DMs | 6 |
| Cursor poll 1s/5s/10s, no wipe | 7, 8, 9 |
| Empty/loading/error | 7, 8 |
| Audit create/archive/Admin delete | 4, 5 |
| Out of scope (mute, SSE, group DMs, …) | not scheduled |

## Placeholder / type review

- No TBD. Service names are locked in the header API list.
- `sortPair` / `parseMentions` / `isConversationUnread` used in Task 1 and called from Task 4–6.
- `addActiveUserToOpenChannels` is the only activation hook name.
- View types `MessageView` / `RailView` / `SyncView` are the UI contract.
