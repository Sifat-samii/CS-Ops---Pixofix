# Ticketing workspace standards

Date: 2026-08-22  
Last updated: 2026-09-02  
Product: TUUO CS Ops (email-as-ticket, Support Desk + Assignment + Ticket Management)

This note answers: what a production CS ticketing workspace must get right, for *this* product. Claims are tied to the source that owns them. Popular helpdesk features that contradict CONTEXT.md or v1 out-of-scope lists are marked **do-not-build**.

## Scope and what this is not

This is not a Zendesk/Freshdesk clone, a portal, or a real-time chat system. A ticket is one Gmail thread `(mailboxId, gmailThreadId)`. Roles are `ADMIN` and `CS_EXECUTIVE`. Product language is Queue, Work/Noise, Present, Online / Busy / On Break, Idle ([CONTEXT.md](../CONTEXT.md)).

Out of scope forever for v1: auto-merge threads, round-robin, fetching Dropbox/Drive binaries, OpenAI, Socket.io ([docs/superpowers/specs/2026-08-21-support-desk-workspace-design.md](../superpowers/specs/2026-08-21-support-desk-workspace-design.md) § Out of scope).

## What this repo already specifies and ships

| Capability | Source | Status |
|---|---|---|
| One Gmail thread = one ticket; no auto-merge | Support Desk spec § Ticket identity | Shipped |
| Idempotent ingest (`EmailEvent`, message uniqueness) | Support Desk spec § Daily process | Shipped |
| Work vs Noise; noise auto-closes | Support Desk spec § Classify | Shipped |
| Admin Queue assign to Present (Online / Busy / On Break); Online auto-assign on a running assigned shift (cap 10, not Idle); Busy and On Break do not auto-receive | Assignment spec § Auto-assign and Queue | Shipped |
| Executive Mine-only (`assertTicketAccess`) | Support Desk spec § Roles | Shipped |
| SLA clocks unchanged (`DEFAULT_SLA_POLICIES`) | Support Desk spec § Data model | Shipped |
| Presence banners, 20s freshness, not a lock | Support Desk spec § TicketPresence | Shipped 2026-08-22 |
| Insert suggested reply / Regenerate; never auto-send | Support Desk spec § Advisory AI | Shipped 2026-08-22 |
| Client internal name on detail when `clientId` matched | Clients spec + Support Desk § Ticket fields | Shipped 2026-08-22 |
| Dual real Gmail OAuth / `users.watch` / `renewWatch` | Support Desk spec § Gmail; [gmail-pubsub.md](../runbooks/gmail-pubsub.md); [2026-08-22-dual-gmail-oauth-design.md](../superpowers/specs/2026-08-22-dual-gmail-oauth-design.md) | Shipped when env tokens are set (`FakeGmailAdapter` if missing) |
| BullMQ, MinIO/ClamAV, RLS | Support Desk spec § Out of scope | Not this product slice |

Assignment rules live behind `createTicketAssignment` / `drainQueue` in `lib/tickets/server/assignment-service.ts`.

## Must-have for correctness (primary sources)

1. **Server authorization, not hidden UI.** Executives must not load other people’s tickets even if they guess the URL. Source: this repo’s Support Desk spec § Roles; Auth.js session is already the login seam.

2. **Idempotent mail ingest.** Duplicate Pub/Sub deliveries and retries must not create duplicate tickets or messages. Source: Support Desk spec § Daily process; Gmail push payloads are `{ emailAddress, historyId }` only — the app must sync via `history.list` from the last `historyId` ([Gmail push notifications](https://developers.google.com/gmail/api/guides/push)).

3. **Watch renewal.** Gmail `users.watch` expires; Google requires calling watch at least once every 7 days (they recommend daily) or updates stop ([Gmail push — Renew mailbox watch](https://developers.google.com/gmail/api/guides/push)). This is why `renewWatch` is a leftover, not optional polish.

4. **Fallback sync if push drops.** Google states notifications can be delayed or dropped; clients must still sync (for example periodically call `history.list`) ([Gmail push — Reliability](https://developers.google.com/gmail/api/guides/push)). This repo already has a worker poll of `QUEUED` events; keep it when real Gmail is connected.

5. **Collision is a banner, not a lock.** Zendesk agent collision tells agents who is viewing or editing; it does not exclusively lock the ticket ([Avoiding agent collision](https://support.zendesk.com/hc/en-us/articles/9186264597146-Avoiding-agent-collision)). This matches TicketPresence copy and “Not a hard lock” in the Support Desk spec.

6. **Never log bodies, tokens, or suggested replies.** Support Desk spec § Security and audit.

7. **Replies send only as `ticket.mailbox.address`.** Never cross-send Client mail from Portal mail. Support Desk spec § Mailboxes.

## Should-have for operators

- Presence heartbeat while the detail page is open (Zendesk equivalent: viewing vs editing states). Shipped as VIEWING / REPLYING.
- Short-poll (≤ 5s) instead of Socket.io so new mail and presence appear. Shipped. Socket.io remains out of scope.
- Advisory AI insert into draft only. Zendesk auto assist is a suggestion visible to agents on the ticket, not an auto-send ([Avoiding agent collision — auto assist](https://support.zendesk.com/hc/en-us/articles/9186264597146-Avoiding-agent-collision)). Same rule here.

## Do-not-build (conflicts with this product)

| Tempting “industry standard” | Why not |
|---|---|
| Round-robin / Play-mode auto-assign | Assignment spec: Online least-loaded full drain only (cap 10, running assigned shift, not Idle); Admin Queue → Present (Online / Busy / On Break). Zendesk Play mode is a different product ([Play mode collision](https://support.zendesk.com/hc/en-us/articles/4408825035674-Troubleshooting-agent-collision-in-Play-mode)). |
| Hard ticket locks | Spec: presence is not a lock. Zendesk collision is also not exclusive lock. |
| Merge two Gmail threads into one ticket | Wrong `sendReply` threadId; Support Desk spec § Ticket identity. |
| OpenAI | Spec: Ollama only. |
| Fetch Dropbox/Drive binaries into MinIO | Spec stores URLs only. |
| Change `TicketStatus` meanings or silent SLA-minute change | Spec § Data model. |
| Rename `pixofix_cs_ops` / `support@pixofix.test` | Leftover identifiers; AGENTS.md. |

## Fit to this workspace

Support Desk = inbox (reply, notes, Mine, Unassigned peek). Assignment = dispatcher (Queue + Present columns). Ticket Management = ops table (SLA, owner). That split is the operator-safe shape: inbox vs dispatch vs reporting list. Do not collapse them again.

Real dual-mailbox Gmail remains the largest correctness gap versus Google’s watch/history contract. Apply `pnpm db:migrate` on the office Postgres so `AvailabilityInterval` / `TicketAssignment.source` exist outside PGlite tests.
