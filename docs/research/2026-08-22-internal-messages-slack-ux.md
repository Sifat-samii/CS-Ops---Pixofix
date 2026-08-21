# Internal Messages — Slack UX research

Date: 2026-08-22  
Product: TUUO CS Ops (native in-app Messages for `ADMIN` and `CS_EXECUTIVE`)

This note answers: what Slack’s own product and API actually do for channels, DMs, threads, forward, mentions, files, unread, and live delivery — so TUUO can copy the **coordination loop** without cloning the rest of Slack. Claims are tied to the source that owns them.

Related design: [2026-08-22-internal-messages-design.md](../superpowers/specs/2026-08-22-internal-messages-design.md). Product language: [CONTEXT.md](../CONTEXT.md). Ticketing is a different product: [2026-08-22-ticketing-workspace-standards.md](./2026-08-22-ticketing-workspace-standards.md) (explicitly not a chat system).

## Scope and what this is not

TUUO Messages is internal text + attachments. It is not Support Desk, not `TicketMessage`, and not a Slack workspace embed.

Do-not-build from Slack’s full surface (unless a later spec says otherwise): huddles/voice/video, canvases, lists, apps, workflows, Slack Connect, custom emoji packs, saved items / Later, pins tabs, mute and per-channel notification schedules, group DMs, private channels, “Also send to channel” thread broadcast.

## Conversations: channels vs DMs

Slack treats **channels** and **direct messages** as the two places conversations happen ([Send and read messages](https://slack.com/help/articles/201457107-Send-and-read-messages); [Find and start conversations](https://slack.com/help/articles/1500000019301-Find-and-start-conversations-)).

- **Channels** are named rooms for a topic, project, or team. Create flow asks for a name and **public or private** ([Create a channel](https://slack.com/help/articles/201402297-Create-a-channel)). By default members can create channels; owners can restrict that.
- **Public vs private:** anyone with access to a public channel can read its Messages tab; a private channel is invite-only ([Understand your actions in Slack](https://slack.com/help/articles/360002063088-Understand-your-actions-in-Slack)).
- **Archive vs delete:** archive closes a channel to new activity but keeps history (searchable on paid plans); delete removes the channel and its messages. `#general` / company-wide default cannot be archived or deleted ([Archive or delete a channel](https://slack.com/help/articles/213185307-Archive-or-delete-a-channel)).
- **DMs** are smaller conversations outside channels. They can be one-to-one **or include up to nine people** ([Understand direct messages](https://slack.com/help/articles/212281468-Understand-direct-messages)). Adding people to a DM creates a **new** group DM with chosen history ([Add people to a direct message](https://slack.com/help/articles/1500002969782-Add-people-to-a-direct-message)). Group DMs can be converted to a private channel ([Convert a group DM to a private channel](https://slack.com/help/articles/217555437-Convert-a-group-direct-message-to-a-private-channel)).

**Fit for TUUO:** company-wide Admin-created channels + 1:1 DMs only. Skip Slack’s public/private split, member-created channels, group DMs, and Slack Connect.

## Threads vs quote vs forward

**Threads.** Slack threads are a nested discussion under one parent so the channel/DM timeline stays uncluttered. Reply-in-thread is a first-class action. Slack also lets you **send the reply back to the channel or DM’s main view** (checkbox on compose, or “Send reply to this channel” after the fact) ([Use threads to organize discussions](https://slack.com/help/articles/115000769927-Message-threads)). Default thread notifications: all replies in 1:1 DMs; in channels/group DMs you are notified if you started, replied, or were mentioned.

The platform model: a message is threaded when it has `thread_ts`. Parent messages have `thread_ts === ts`; replies have `thread_ts` different from `ts`. Channel history (`conversations.history`) is the main timeline; replies are fetched with `conversations.replies` ([Retrieving messages](https://docs.slack.dev/messaging/retrieving)). Broadcasting a thread reply to the channel is a distinct event (`thread_broadcast` on the [message event](https://docs.slack.dev/events/message)).

**Forward.** Slack’s product verb is **Forward**. Hover → Forward message → pick a channel or DM → optional note → send. Copying a message link and pasting it elsewhere expands a preview; private/DM links can show the message or only the link ([Forward messages in Slack](https://slack.com/help/articles/203274767-Forward-messages-in-Slack)).

**Quote.** Slack’s native “quote this message in the same timeline” is weaker than WhatsApp; people forward, link, or use formatting. TUUO chose WhatsApp-style quote for DMs (and optionally channels) as an explicit product difference.

**Fit for TUUO:** one-level threads in channels only (no “Also send to channel” in v1). Quote-reply in DMs. Forward to a channel or 1:1 DM with optional note.

## Mentions

- **@user:** typing `@` then a name notifies that person. In a public channel they get Activity even if they have not joined; in a private channel they are not notified until invited. In a DM they are notified only if they are in that DM ([Use mentions in Slack](https://slack.com/help/articles/205240127-Use-mentions-in-Slack)).
- **@channel:** notifies **all members of that channel**, active or away, desktop and mobile ([Notify a channel or workspace](https://slack.com/help/articles/202009646-Notify-a-channel-or-workspace)).
- **@here:** notifies only members who are **currently active** in that channel.
- **@everyone:** only in the **general** channel (everyone except guests is auto-added there); notifies all members of that channel, active or away.

These workspace mentions do **not** notify people with paused notifications, and do **not** notify when used **in threads**. Channels with six or more members get a send confirmation. Owners can restrict who may use `@channel` / `@here` / `@everyone` ([Manage who can notify a channel or workspace](https://slack.com/help/articles/115004855143-Manage-who-can-notify-a-channel-or-workspace)).

**Fit for TUUO:** `@user` and `@all`. `@all` maps to Slack `@channel` (every member of this conversation), not `@everyone` (workspace-wide general) and not `@here` (active-only — TUUO has no chat presence in v1). Because every ACTIVE user is auto-added to every channel, `@all` and `@everyone` would be the same set in this product; keep one token (`@all`). Confirm before send when the channel has six or more members (Slack’s own warning threshold).

## Files

Slack attaches files **to a message** in a channel, DM, or thread. Product limit: files up to **1 GB**; drag-and-drop up to **10 files** at once; image previews have pixel caps; Office files over 50 MB skip preview ([Add files to Slack](https://slack.com/help/articles/201330736-Add-files-to-Slack)). A file can be shared again into another channel or DM.

Platform: files are first-class objects later **shared** into conversations. History payloads use a `files` array on the message. Upload is no longer a single `files.upload` POST; Slack’s current flow is `files.getUploadURLExternal` then `files.completeUploadExternal` ([Better way to upload files](https://api.slack.com/changelog/2024-04-a-better-way-to-upload-files-is-here-to-stay)). Free-plan storage is 5 GB and older files can be tombstoned ([Slack API changelog](https://api.slack.com/changelog/2021-02-24-how-we-broke-your-slack-app)).

**Fit for TUUO:** keep the existing ticket attachment **contract** (MIME allowlist, 25 MB, quarantine → scan → private), but a **new** attachment table. Do not adopt Slack’s 1 GB limit. Do not reuse Prisma `Attachment` (`ticketId` + `mailboxId` required). Forward may reference the same stored object if it is already `CLEAN`.

## Unread, badges, mute

- A **bold** channel or DM in the sidebar means unread messages in that conversation ([Send and read messages](https://slack.com/help/articles/201457107-Send-and-read-messages)).
- Default: sidebar bold for unread; **red badge** when mentioned or a keyword matches ([Customise your notifications in Slack](https://slack.com/intl/en-gb/resources/using-slack/customize-your-notifications-in-slack)).
- Preferences: notify about Everything vs Mentions and DMs; dock/app-icon badge for new activity (DMs, keywords, mentions, thread replies, and more) ([Configure your Slack notifications](https://slack.com/help/articles/201355156-Configure-your-Slack-notifications)).
- **Mute** hides typical banners/sounds; muted conversations can hide from the sidebar, but mention/DM numbered badges still appear ([Mute channels and direct messages](https://slack.com/help/articles/204411433-Mute-channels-and-direct-messages)). Per-conversation overrides exist (all posts vs mentions, follow every thread) ([Manage notifications for specific channels and DMs](https://slack.com/help/articles/360056534254-Manage-notifications-for-specific-channels-and-direct-messages)).

**Fit for TUUO v1:** bold unread + mention badge on the rail and a count of unread conversations on the Messages nav item. Opening a conversation marks it read. Mute, keyword alerts, email/push, and the header bell are later.

## Edit, delete, reactions, search, pin, save

- **Edit / delete:** members can edit and delete **their own** messages unless owners restrict it. Owners/admins can also delete others’ messages in public/private channels and group DMs they are in. Delete is permanent; there is no bulk delete ([Edit or delete messages](https://slack.com/help/articles/202395258-Edit-or-delete-messages); [Manage permissions for message editing and deletion](https://slack.com/help/articles/115004868646-Manage-permissions-for-message-editing-and-deletion)). Desktop: ↑ edits last own message; `E` / Delete when a message is focused ([Keyboard shortcuts](https://slack.com/help/articles/201374536-Slack-keyboard-shortcuts)).
- **Reactions:** emoji reactions are a core message action (`R` shortcut). Custom emoji packs are a separate product surface — out of TUUO v1.
- **Search:** workspace search across messages/files/people/channels, with modifiers such as `in:#channel` ([Search in Slack](https://slack.com/help/articles/202528808-Search-in-Slack)). ACL is implied: you only hit conversations you can access.
- **Pin:** pin to channel/DM; pins collect in a Pins tab ([Add and manage tabs](https://slack.com/help/articles/32562841868307-Add-and-manage-tabs-in-channels-and-direct-messages)).
- **Save / Later:** saved items are **private to you** ([Understand your actions](https://slack.com/help/articles/360002063088-Understand-your-actions-in-Slack)).

**Fit for TUUO v1:** own edit; own or Admin delete (tombstone so threads/quotes do not dangle — a safer internal choice than Slack’s permanent wipe); Unicode reactions; global search limited to membership. Pin and save are later.

## Live delivery (apps vs the Slack client)

Slack’s **product client** is a persistent connection. Slack’s **platform** for apps:

- **Events API** is the current way Slack pushes activity to *your* app: HTTP request URL or **Socket Mode** (WebSocket, no public URL) ([Events API](https://docs.slack.dev/apis/events-api/); [Using Socket Mode](https://docs.slack.dev/apis/events-api/using-socket-mode)).
- **Legacy RTM** is a WebSocket API for classic apps; Slack tells developers to prefer Events API; classic/RTM path is being retired ([FAQ: Events vs Socket Mode vs RTM](https://docs.slack.dev/faq)).
- Message events say clients should display a message immediately when received over RTM ([message event](https://docs.slack.dev/events/message)).

That is how **Slack apps** receive events, not a requirement that TUUO open a WebSocket.

Browser **SSE** (`EventSource`) is one-way server→client, `text/event-stream`, auto-reconnect. Without HTTP/2, browsers cap concurrent SSE connections per domain at a very low number (historically 6) ([MDN: Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)). Multi-tab office use plus a single Next.js process makes SSE easy to get wrong.

This repo already short-polls Support Desk (`router.refresh` every 5s) and explicitly left Socket.io out of ticketing ([ticketing research](./2026-08-22-ticketing-workspace-standards.md); Support Desk spec). Redis/BullMQ are composed but not wired ([AGENTS.md](../../AGENTS.md) known gaps).

**Fit for TUUO v1:** incremental HTTP cursor poll (~1s open timeline, ~5s rail, ~10s nav badge on other pages). Not full-page RSC refresh. Not WebSockets/SSE until Redis fan-out exists.

## Matrix (data-model hint only)

[Matrix](https://spec.matrix.org/) models a room, membership, and a DAG of events. Useful reminder: **membership is the ACL**, and DMs are rooms with two members — not a separate message type. TUUO will not federate, sync, or speak Matrix.

## Minimum Slack-like UX vs “all of Slack”

Must-have for this product to replace Slack/WhatsApp/Telegram **text**:

1. Channel list + 1:1 DM list with unread
2. Send/receive plain text in the open conversation
3. Attachments on a message
4. `@user` and `@all`
5. Channel threads + DM quotes
6. Forward to another conversation
7. Edit own / delete own (Admin delete)
8. Reactions
9. Search across conversations you can see
10. Near-live delivery while Messages is open

Later (real Slack, not TUUO v1): mute, pins, saved items, markdown/mrkdwn, typing, presence dots, group DMs, private channels, thread broadcast, huddles, canvases, apps, workflows, custom emoji, email/push, notification schedules.

## Pitfalls when cloning Slack in a small internal app

1. **Scope explosion** — Slack is channels + DMs + threads + files + apps + huddles + canvases + workflow + Connect. Copying “all UX” is a multi-year product.
2. **Reusing ticket messages** — `TicketMessage` is Gmail. Mixing them breaks send, ACL, and CONTEXT.md **Internal note**.
3. **Admin omniscience** — Slack workspace owners do not automatically read every 1:1 DM in the product UI. TUUO Admin must not see other people’s DMs unless they are the other party.
4. **Join vs auto-member** — Slack `@channel` only reaches people who joined. If TUUO channels are company-wide but opt-in join, `@all` misses the floor. Auto-add ACTIVE users is the consistent choice.
5. **WebSocket tax** — a second realtime stack beside 5s desk poll, with no Redis pub/sub, fails on a second app process.
6. **File ACL** — Slack files become visible by **sharing into** a conversation. TUUO must authorize download by **current conversation membership**, not by “has the object key”.
7. **Thread broadcast** — “Also send to channel” duplicates messages and complicates unread. Defer it.

## Sources (primary)

| Topic | Owner |
| --- | --- |
| Send/read, unread bold | [slack.com/help … Send and read messages](https://slack.com/help/articles/201457107-Send-and-read-messages) |
| Channels vs DMs | [Find and start conversations](https://slack.com/help/articles/1500000019301-Find-and-start-conversations-) |
| Create public/private channel | [Create a channel](https://slack.com/help/articles/201402297-Create-a-channel) |
| Archive | [Archive or delete a channel](https://slack.com/help/articles/213185307-Archive-or-delete-a-channel) |
| DMs / group DMs | [Understand direct messages](https://slack.com/help/articles/212281468-Understand-direct-messages) |
| Threads + also send to channel | [Message threads](https://slack.com/help/articles/115000769927-Message-threads) |
| Thread `thread_ts` | [Retrieving messages](https://docs.slack.dev/messaging/retrieving) |
| Forward | [Forward messages in Slack](https://slack.com/help/articles/203274767-Forward-messages-in-Slack) |
| @user | [Use mentions](https://slack.com/help/articles/205240127-Use-mentions-in-Slack) |
| @channel / @here / @everyone | [Notify a channel or workspace](https://slack.com/help/articles/202009646-Notify-a-channel-or-workspace) |
| Files (product) | [Add files to Slack](https://slack.com/help/articles/201330736-Add-files-to-Slack) |
| Files (API) | [Upload files changelog](https://api.slack.com/changelog/2024-04-a-better-way-to-upload-files-is-here-to-stay) |
| Notifications / badges | [Configure notifications](https://slack.com/help/articles/201355156-Configure-your-Slack-notifications) |
| Mute | [Mute channels and DMs](https://slack.com/help/articles/204411433-Mute-channels-and-direct-messages) |
| Edit/delete | [Edit or delete messages](https://slack.com/help/articles/202395258-Edit-or-delete-messages) |
| Search | [Search in Slack](https://slack.com/help/articles/202528808-Search-in-Slack) |
| Pin | [Channel/DM tabs](https://slack.com/help/articles/32562841868307-Add-and-manage-tabs-in-channels-and-direct-messages) |
| Events API / Socket Mode / RTM | [Events API](https://docs.slack.dev/apis/events-api/), [FAQ](https://docs.slack.dev/faq) |
| SSE | [MDN EventSource](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) |
