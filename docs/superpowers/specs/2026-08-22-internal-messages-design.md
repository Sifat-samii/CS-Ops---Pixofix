# TUUO CS Ops Internal Messages Design

Date: 2026-08-22  
Last updated: 2026-09-04  
Status: Shipped

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md). Slack evidence: [2026-08-22-internal-messages-slack-ux.md](../../research/2026-08-22-internal-messages-slack-ux.md).

## Implementation status (2026-08-25)

Shipped: `/workspace/messages` for both roles; nav after Support Desk with unread badge (`MessagesUnreadBadge`, SSR `unreadCount` + 10s poll on `/api/messages/unread-count`). Prisma `Conversation*` models. `lib/messages/domain`, `lib/messages/server/message-service.ts` (channels, DMs, send/edit/delete, threads, quotes, mentions, reactions, forward, search, sync, attachments). Shared upload policy in `lib/storage/attachment-policy.ts`. `app/(protected)/messages/actions.ts`, `app/api/messages/*` (sync, rail, unread-count, members, attachments). Workspace UI (`messages-workspace`, rail, timeline, composer, thread pane). E2E in `tests/e2e/messages.spec.ts`. Post-login landing stays Support Desk. Header bell is the **notifications** bell (not a Messages unread surface). `/notifications` is shipped elsewhere and is not this module.

Added 2026-08-24: persisted Starred state. An Admin starring a channel changes its company-wide default; members inherit that default unless they set a personal override. DM stars remain personal. Messages also renders the platform’s shared Online / Busy / On Break / Absent / blue Idle presence in the rail, direct header, people picker, member list, and author avatars.

Isolation: do not reuse `TicketMessage`, ticket `Attachment`, or the unused `Notification` model.

## Goal

Keep CS coordination inside TUUO so people stop switching to Slack, WhatsApp, or Telegram for **text**. **Messages** is a native workspace: company-wide **channels**, **1:1 direct messages**, attachments, threads (channels), quotes (DMs and channels), `@user` / `@all`, forward, edit/delete, emoji reactions, and search.

Messages is **not** Support Desk. A ticket stays one Gmail thread. An **Internal note** stays a ticket-only note that is never sent via Gmail.

## Roles and access

- Both `ADMIN` and `CS_EXECUTIVE` use `/workspace/messages`.
- Create and archive channels: `ADMIN` only (`requireRole(["ADMIN"])` on those actions).
- Send, react, search, start a DM, upload/download: any signed-in member of that conversation.
- Hiding nav is not authorization. Unknown or forbidden paths still redirect to `/workspace/support-desk?notice=forbidden`.
- Admin does **not** read another pair’s 1:1 DM. Membership is the ACL.

## Routes and nav

| Path | Who | Screen |
|------|-----|--------|
| `/workspace/messages` | both | Messages workspace (rail + timeline + optional thread pane) |

Register `/workspace/messages` in `ROUTE_ROLES` as both roles. Add **Messages** to Admin and Executive **Workspace** nav immediately after Support Desk. Unread badge on that item = count of conversations with unread (not raw message count).

`proxy.ts` already matches `/workspace/:path*`. Post-login landing stays `/workspace/support-desk`. Header bell is `/notifications`, not Messages. `/notifications` is shipped elsewhere and is not this module.

## Product language

- **Messages** — the module and nav label.
- **Channel** — named company-wide room.
- **Direct message** / **DM** — 1:1 conversation.
- **Thread** — nested replies under one channel parent.
- **Quote** — in-timeline reply that shows a snippet of the original.
- **Forward** — copy a message into another channel or DM with optional note.
- **Mention** — `@user` or `@all`.
- **Unread** — conversation has newer visible messages than the viewer’s last-read.

Avoid: Chat (as the product name), Internal note, ticket message, `@channel` / `@here` / `@everyone` as UI tokens (this product uses `@all`).

## Isolation (do not reuse)

- Do not store Messages rows as `TicketMessage`.
- Do not reuse Prisma `Attachment` (requires `ticketId` and `mailboxId`).
- Do not reuse Prisma `Notification` (`ticketId`-shaped, unused). Unread + mention badges are v1 alerts.
- Do not use `/workspace/files` (local-only preview).
- Do not use `TicketPresence` or Socket.io.
- Do not `router.refresh()` the whole Messages page every 5s. Desk refresh stays on Support Desk / tickets / assignment only.

## Surfaces (v1)

### Layout

Three panes on `/workspace/messages`:

1. **Left rail** — Starred, Channels (non-archived first; archived in a collapsed **Archived** section), then Direct messages. Filter box over the lists. Unread names are bold. A mention in that conversation shows an `@` badge. **New message** opens a people picker (ACTIVE users except self; show `name`, `employeeId`, and shared presence). Admin: **New channel** at the top of Channels. Admin star/unstar on a channel changes the default for all users; other stars are personal. The shell header is the page heading (**Messages**); the rail has no duplicate `h1`. The workspace stays `aria-labelledby="page-title"`.
2. **Center** — conversation header (channel `#name` or the other person’s name + shared presence), timeline, composer. Person avatars use the same presence source as the rest of the platform.
3. **Right** — thread pane when a channel thread is open; otherwise closed. DMs never open this pane.

No fourth pane for pins, files, or canvas.

### Channel timeline

- Oldest at top, newest at bottom. Date separators.
- Main timeline shows root messages only (`parentId` null). Each root with replies shows a reply count; click opens the thread pane.
- Quote is available on channel messages too (creates a new root with `quotedMessageId`).
- Thread replies stay in the thread. There is no “Also send to channel”.

### DM timeline

- All messages are roots. Quote is the reply. No thread pane and no `parentId` on DMs.

### Composer

- Plain text, newlines allowed, max **8000** characters. Auto-link `http://` and `https://` URLs in the UI. No markdown.
- Enter sends; Shift+Enter newline. Disable send while in flight.
- `@` typeahead: channel members + `@all` in channels; in a DM, only the other person (no `@all`).
- Attach: button + drag-and-drop. Same MIME allowlist and 25 MB cap as tickets (`lib/storage/types.ts`). Images `image/png` and `image/jpeg` preview inline after `CLEAN`; other types are a download chip.
- `@all` in a channel with **six or more** members: confirm before send.

### Message actions

- Channel: Reply in thread, Quote, Forward, Add reaction, Edit (author), Delete (author or Admin).
- DM: Quote, Forward, Add reaction, Edit (author), Delete (author or Admin).
- Edit shows an **edited** marker. Delete is a tombstone: UI copy **This message was deleted**; body and attachments hidden; thread/quote/forward pointers remain valid.
- Reactions: Unicode emoji; toggle own `(message, user, emoji)`; show count. No custom emoji.
- Forward: modal to pick a channel or DM the viewer belongs to, optional note, then a new message with `forwardedFromId` and attribution **Forwarded from …**. `CLEAN` attachments are referenced by the same `objectKey` (new `ConversationAttachment` rows pointing at the existing object). Infected/quarantined files are not forwarded.

### Search

Messages header search. Query matches `body` (case-insensitive) across conversations the viewer is a member of. Exclude tombstones. Results grouped by conversation; click jumps to the message (open thread pane if it is a thread reply). No modifiers (`in:`, `from:`) in v1.

### Empty, loading, error

Every surface needs them, with stable layout:

- No channels: Admin sees create; executive sees **No channels yet**.
- No DMs: **Start a direct message**.
- Empty conversation: **No messages yet**.
- Search no hits: **No messages match**.
- Poll failure: banner + retry; **do not** clear the timeline.
- Send failure: composer keeps the draft; control re-enabled.
- Attachment rejected (type, size, infected, scan failed): do not post the message; plain-language error.

## Data model (additive)

Prisma names use **Conversation\*** so they never collide with `TicketMessage` / `Attachment`.

### Enums

- `ConversationType`: `CHANNEL` | `DIRECT`
- `ConversationMentionKind`: `USER` | `ALL`
- Reuse `AttachmentScanStatus` for message files.

### `Conversation`

- `id`, `type`, `name` (required unique among channels; null on DMs), `topic` optional, `createdById`, `archivedAt` optional, `defaultStarred` (Admin-controlled channel default), timestamps.
- Channel names: required, 2–80 characters after normalize. Trim, lowercase, collapse spaces/underscores to hyphens, allow `[a-z0-9]+(-[a-z0-9]+)*` only (e.g. `shift-handoff`). Unique among all channels including archived. Display as `#shift-handoff`. Reject empty or duplicate names.

### `ConversationMember`

- `conversationId`, `userId`, unique pair.
- `lastReadAt`, `lastReadMessageId` optional.
- `mentionedAt` optional — set when a visible mention targets this member; cleared when they open the conversation. Drives the `@` rail badge.
- `starredOverride` nullable — null follows `Conversation.defaultStarred`; true/false is the member’s explicit choice. DM stars always use this field.

### `DirectPair`

- `conversationId` unique, `userIdLow`, `userIdHigh` with `userIdLow < userIdHigh`, unique `(userIdLow, userIdHigh)`.
- Guarantees one DM per pair. Opening a DM from the picker finds or creates this row.

### `ConversationMessage`

- `conversationId`, `authorId`, `body` (empty string on tombstone).
- `parentId` optional — thread root; **channels only**; one level (a reply cannot be a parent).
- `quotedMessageId` optional — original must already belong to the same conversation. The UI preview reads the original’s current body (or the tombstone copy if it was deleted). Do not snapshot text on send.
- `forwardedFromId` optional — original must be a message the author could read at send time. Forward **from** an archived channel is allowed; forward **into** an archived channel is not. Forward to a person finds or creates that 1:1 `DirectPair` then posts.
- `editedAt`, `deletedAt` optional.
- `createdAt`, `updatedAt`.
- Index `(conversationId, createdAt)` and `(conversationId, parentId, createdAt)`.

### `ConversationMention`

- `messageId`, `kind`, `userId` (the notified person).
- For `@all`, insert one row per member except the author (kind `ALL`).
- For `@user`, one row (kind `USER`) only if that user is a member of the conversation; unknown tokens are plain text.

### `ConversationReaction`

- `messageId`, `userId`, `emoji` (Unicode string). Unique `(messageId, userId, emoji)`.

### `ConversationAttachment`

- `messageId`, `fileName`, `mimeType`, `sizeBytes`, `scanStatus`, `objectKey`.
- No `ticketId`, no `mailboxId`. Object key prefix `messages/{conversationId}/{uuid}`.
- Download: member of `message.conversation` + `scanStatus === CLEAN` via authenticated `GET /api/messages/attachments/[id]` (not a MinIO or `https://files.local/` URL). Do not reuse ticket `Attachment` or ticket `signedDownloadUrl`.

Do not add clock or ticket FKs. Do not change `Ticket`, `TicketMessage`, or email `Attachment`.

## Membership rules

- **Create channel (Admin):** in one transaction, insert `Conversation` type `CHANNEL` and a `ConversationMember` for every user with `accountStatus === ACTIVE` (both roles).
- **Activate user:** when a user becomes `ACTIVE`, add them to every channel with `archivedAt == null` they are not already on. Do not add them to DMs.
- **Deactivate / pending:** they remain members (history). They cannot sign in to send. People picker and `@` typeahead list **ACTIVE** users only.
- Members cannot leave a channel in v1 (mute is later). Archive is how a channel disappears from the default rail.
- **Archive (Admin):** set `archivedAt`. Timeline becomes read-only (no send, attach, react, edit, delete, thread reply, quote, forward-into). Forward-from and search remain. Rail: under **Archived**.
- **Start DM:** any two distinct ACTIVE users. Creating the pair does not require a first message. You cannot DM yourself.

@all is defined as all **current members** of that channel except the author. Because membership is auto-add of ACTIVE users, that is the CS floor minus people who have not been activated.

## Unread

A conversation is unread for a viewer when they are a member and there exists at least one non-tombstone `ConversationMessage` in that conversation (root **or** thread reply) whose `authorId` is not the viewer and whose `createdAt` is after `lastReadAt` (`lastReadAt` null counts as unread if any such message exists).

Opening the conversation in the center pane, or opening a thread of that conversation, sets `lastReadAt = now()`, sets `lastReadMessageId` to the latest message id in that conversation, and clears `mentionedAt`.

Nav badge = number of conversations that are unread for the viewer. Mention badge on a row is independent (`mentionedAt` set).

Own messages do not leave the conversation unread for the author. Edits, reactions, and attachment scan updates do not mark a conversation unread; only a new `createdAt` from someone else does.

## Mentions (parse)

On send, scan the body for:

- `@all` as a whole token (channels only; ignore in DMs and inside threads the same way Slack skips workspace mentions in threads — **v1 still records `@all` in channel root messages only**, not in thread replies).
- `@` plus a member’s name or `employeeId`. Ambiguous names: typeahead must pick an id; raw unmatched `@foo` stays literal text.

Mentioned members get `mentionedAt = now()` if not the author.

## Live delivery

While `/workspace/messages` is open:

- Poll `GET` incremental sync for the **open conversation** about **1s** (`after` cursor).
- Poll the **rail** (unread, mention badges, new DMs/channels) about **5s**.

On other pages, the shell fetches the nav unread count about **10s**. Do not refresh the whole RSC tree for Messages.

**Cursor:** clients send `afterMessageUpdatedAt` (ISO timestamp) plus `afterId`. The server returns:

- new messages with `createdAt` after the cursor
- messages whose `updatedAt` is after the cursor (edits, tombstones)
- reaction and attachment rows for those messages
- conversation member unread fields for the viewer

Send, edit, delete, react, forward, and upload are **server actions** (or POST route handlers) that persist first; the next poll reconciles. Optimistic append is allowed; the in-flight control stays disabled until the action returns.

Poll failure: keep cached timeline, show retry. SSE, WebSockets, Redis pub/sub, and BullMQ are out of v1 (single office-server process).

## Attachments pipeline

Sibling of `ingestAttachment` in `lib/attachments` (or `lib/messages/server/attachments.ts`) that:

1. Validates MIME + size with the existing helpers.
2. `put` to quarantine, scan, `move` to private on `CLEAN`.
3. Inserts `ConversationAttachment`.
4. The parent `ConversationMessage` is created **only after** every attached file is `CLEAN`. If any file is `INFECTED` or `FAILED`, persist nothing user-visible and return an error.

Forward of a `CLEAN` file does not re-scan; it inserts a new attachment row with the same `objectKey`. Download ACL is always “member of **this** message’s conversation”.

Never log file bytes, signed URLs, or message bodies.

## Permissions matrix

| Action | Who |
|--------|-----|
| Open Messages | both roles |
| Create / archive channel | ADMIN |
| Send in channel | member, channel not archived |
| Send in DM | the two members |
| Reply in thread | channel member, not archived, parent is a root in that channel |
| Quote | member, target message in that conversation |
| Forward | member of source; member of destination; destination not archived |
| Edit body | author, not tombstoned, conversation not archived |
| Delete (tombstone) | author or ADMIN, conversation not archived |
| React | member, conversation not archived, message not tombstoned |
| Search | membership ACL |
| Download file | member + CLEAN |

## Domain and files (when implemented)

Follow existing module shape:

- `lib/messages/domain/` — types, mention parse, unread, DM pair sort, channel name normalize
- `lib/messages/server/message-service.ts` — all mutations and lists
- `app/(protected)/workspace/messages/` — page
- `app/(protected)/messages/actions.ts` — server actions
- `app/components/messages-*.tsx` — rail, timeline, composer, thread pane, search, forward modal

Authorization checks belong in the service, not only in the UI.

## Security and audit

- Server checks membership on every read and write.
- Do not log bodies, tokens, signed URLs, or attachment bytes.
- Do not weaken role checks to “make DMs visible to Admin”.
- `AuditLog` for Admin create/archive channel and Admin delete of another user’s message. Ordinary send/edit/react are not audit rows in v1.

## Testing

- Unit: channel name normalize; DM `userIdLow`/`userIdHigh`; mention parse (`@all`, employeeId, unmatched token); unread predicate; `@all` skipped in thread replies and DMs.
- Integration: create channel auto-members; activate user joins existing channels; send/edit/tombstone; thread vs quote; forward with shared `objectKey`; attachment scan gate; search cannot see another pair’s DM (including when the viewer is Admin); archived channel rejects send.
- E2E: Admin creates a channel; two users exchange a DM; `@` mention updates the rail; unread badge on Messages nav.

`pnpm release:check` after implementation.

## Out of scope (v1)

Group DMs, private channels, join/leave/mute, pins, saved items, typing indicators, markdown, custom emoji, huddles/calls, canvases, apps, workflows, read receipts, “Also send to channel”, email/push, header bell, linking tickets into a channel, replacing `/notice` or `/notifications`, WebSockets, SSE, Redis fan-out, Mattermost/Matrix/Rocket.Chat.

## Compatibility

Additive Prisma models only. No change to `TicketStatus`, Gmail ingest, or `Attachment`. A later SSE/Redis delivery change must keep the same message contracts (ids, membership, tombstones).
