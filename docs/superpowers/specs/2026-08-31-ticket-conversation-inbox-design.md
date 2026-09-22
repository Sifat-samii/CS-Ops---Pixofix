# TUUO CS Ops Ticket Conversation Inbox Design

Date: 2026-08-31  
Last updated: 2026-09-03  
Status: Approved, shipped  

Related: [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md), [2026-08-30-ticket-detail-workspace-design.md](./2026-08-30-ticket-detail-workspace-design.md), [2026-08-23-human-only-client-email-policy.md](./2026-08-23-human-only-client-email-policy.md), [2026-09-03-ticket-email-attachments-design.md](./2026-09-03-ticket-email-attachments-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

Where this file disagrees with the 08-31 Zendesk spec on **center thread chrome only**, this file wins. Tabs, left/right rails, footer, followers, Closed-is-final, six statuses, Take/Release, and human-only email stay as in those specs. This file **lifts Conversation CC** out of the 08-31 “CC/BCC out of scope” line. **BCC stays out of scope.** Email-file chips, the Attachments rail download, and `GET /api/tickets/attachments/[id]` are specified in the 09-03 attachments design.

## Goal

On `/workspace/tickets/[ticketId]`, show the Gmail thread as a message inbox: customer and other inbound mail on the left, mailbox-authored replies on the right, each bubble greeting through signature (Gmail three-dots / quoted history hidden), a branded Pixofix signature visible while composing and sent with **Send reply**, and Conversation CC visible on bubbles and editable in the composer.

## Layout

TUUO shell, session tabs in the header (see the tabs spec), left properties, right customer rail, and **More on this ticket** stay. Apply macro / Submit as / Submit / Send reply sit in the **center column** under the composer so the left and right rails stay full height and are not joined by a full-width footer. Only the center conversation changes.

- **Order:** oldest at the top, newest above the composer (no Newest first toggle). `ticket-workspace-shell.tsx` center is `overflow-hidden` with `max-xl:min-h-[28rem]` (not a max-xl height cap on the thread) and `grid-rows-[minmax(0,1fr)_auto]` so the footer stays in that column. The center column in `ticket-detail-workspace.tsx` is `grid-rows-[auto_minmax(12rem,1fr)_auto]` so the thread cannot collapse below 12rem — do not use `flex-1`, `max-h-[42%]`, or an unbounded `auto` composer row; those let a tall composer eat the thread. The thread is `h-full min-h-0 overflow-y-scroll overscroll-contain`. The composer is capped at `max-h-52` and may scroll internally. The public-reply textarea is `min-h-20` and `resize-none` so dragging it cannot hide the thread. A **Minimize reply** control on the right of the To / From / Cc row hides the composer body and the center-column footer (`#ticket-workspace-footer` uses `empty:hidden`) so the inbox can fill the column; **Expand reply** restores them without dropping the draft or attached files. Internal notes get the same control on a matching top row. There is no First response needed strip. It opens scrolled to the latest message.
- **Inbound** (`INBOUND`, anyone except our mailbox — customer or another party on the thread): left-aligned bubble.
- **Outbound** (`OUTBOUND`, from the ticket mailbox such as `support@pixofix.com`): right-aligned bubble.
- **Internal note:** full-width center card, tan/warning, never a chat bubble, never Gmail, no signature, no To/CC.
- **Density:** inbox body is `text-sm leading-5` (14px / 20px) with `space-y-2` paragraph gaps — readable Gmail-like type, not 15px/`leading-7`. Bubbles use `px-3 py-2.5`, list `space-y-2.5 px-3 py-3`, `max-w` up to 48rem so more characters fit per line. Outbound bubbles use the compact Pixofix signature. Chrome (sender, time, CC) stays `11px`.
- **Chrome on a bubble:** one row, sender (address or name) truncated on the left, time (`Asia/Dhaka`, tabular) on the right — same 11px line, no extra padding. Then the visible body, attachment chips for files on that message (`TicketAttachmentChip`; PNG/JPEG preview + download, other types download only, unclean visible and blocked), and Conversation CC chips when that message has CC. No To, Subject, or Email N of N on the bubble. Subject stays on the ticket header. Legacy files with `messageId = null` stay in the Attachments rail only.
- **Empty:** existing “No messages yet”. **Error:** existing ticket error boundary. Long visible bodies may still collapse after a high character limit; quoted history does not count toward that limit because it is not shown.

## Visible body (quote stripping)

Display uses a **visible body** derived from `textBody`. The stored Gmail body is never rewritten.

Each bubble shows **that email only**: greeting through signature (the range Gmail shows before the three-dots trimmed-content control). Quoted history is hidden.

Strip quoted history only:

1. Gmail `On … wrote:` headers, including headers Gmail wraps across two or more lines (address on the next line, then `wrote:`).
2. `-----Original Message-----`, forwarded-message banners, and Outlook `From:` / `Sent:` blocks.
3. A trailing run of `>` quoted lines when Gmail omits an `On … wrote:` header.

Keep the signature that belongs to this email.

- **Outbound:** if the visible text contains a Pixofix support signature, **render it as the Gmail visual block** (mark, bold name, optional pronouns from that email’s text, italic designation, mailbox | pixofix.com, hr, pixofix wordmark, Facebook · LinkedIn · Web, book-a-call). Parse Gmail’s plaintext (`Support@pixofix.com <Support.cs@pixofix.com> *|* pixofix.com`, markdown asterisks, optional space before `(he/him)`) and our generated `support@pixofix.com | pixofix.com`. Do this for every mailbox sender — Admin, CS executive, or mail sent from Gmail — from that email’s text, not from `createdBy`.
- **Inbound (client and other parties):** show the entire visible body as **Gmail plaintext**, including the customer’s own sign-off. `gmailDisplayLines` (built on `spaceGmailPlaintext` / `gmailPlaintextParagraphs`) keeps stored line breaks, collapses long blank runs, and inserts a Gmail-style blank line after packed closings (`Thanks,`) and around a `--` signature delimiter. It then styles that plaintext the way Gmail’s text view does: Arial-like 14px / `#222` body; `*italic*` emphasis; `Here <https://…>` and bare `http(s)` / `www.` as blue underlined links (`target=_blank` `rel=noreferrer`, `http`/`https` only; `javascript:`/`data:`/`mailto:` never become href); RFC `--` starts a client signature (italic `#5e5e5e`, URL-only lines not italic). Never render the Gmail visual Pixofix block on inbound, even if the text happens to contain one. Do not render inbound `htmlBody` (no DOMPurify).

Domain helpers live next to ticket mail: `lib/tickets/domain/email-body.ts` (`visibleEmailBody`, `stripQuotedHistory`, `splitVisibleEmail`, `spaceGmailPlaintext`, `gmailDisplayLines`, `gmailPlaintextParagraphs`) and `lib/tickets/domain/reply-signature.ts` (`parseReplySignature` / `appendReplySignature`). `splitVisibleEmail` quote-strips then calls `parseReplySignature` for `OUTBOUND` only; inbound and internal return the visible body with `signature: null`. Quoted history stays in email-body. The inbox uses `gmailDisplayLines` for inbound display only (`InboundPlaintext` in `ticket-thread.tsx`). Unit-test Gmail `On … wrote:` plus `>` quotes, including the Travis / support example from the design screenshots. Unit-test `gmailDisplayLines` for a client `--` signature (`*Here <url>*`, site URL not italic) and `javascript:` / `data:` / `mailto:` staying unlinked. Unit-test `splitVisibleEmail` / `parseReplySignature` for a pasted Gmail Pixofix block, a generated Admin signature, inbound with a Pixofix-looking block staying full plain text, and a customer sign-off.

## Signature template

Customer-facing. In-app chrome stays TUUO. Links stay Pixofix (`pixofix.com`, Facebook, LinkedIn, book-a-call) as on the current mail template. There is no Pixofix bitmap in `public/`; use a small generated mark plus the text wordmark `pixofix`.

**Fields**

- **Name:** `User.name` of the signed-in sender (composer and **Send reply** only). Inbox bubbles do not rebuild this template from `TicketMessage.createdBy`.
- **Designation:** `User.designation` as stored (Admin vs Executive is already the profile value). Do not invent a pronouns column.

**Composer (public reply only)**

The compose card is one outgoing letter:

1. One compact address line: **To** · **From** · **Cc** chips · **Add CC**, with **Minimize reply** on the right. Height stays one row until **Add CC** expands an input below. Minimize hides attach/textarea/signature and the footer; To / From / Cc stay.
2. Attach files on the **left** of the next row, Public reply / Internal note on the **right**.
3. Message textarea — typed reply only (`min-h-20`). Macros and Insert AI suggestion insert here.
4. Signature template **inside the same card**, under the textarea, always visible while typing. Composer uses the compact signature (`TicketReplySignature` `compact`) so the branded block fits inside `max-h-52`. The divider between person and pixofix is a **short** name-width line, not a full-width rule. Not raw `*Name*` in the field.

Internal notes: no signature block. Follower-only: notes only (no Submit as).

**Send**

**Send reply** still requires a non-empty typed message (whitespace-only does not count even if the signature is showing). The Gmail payload is typed message + generated signature (plain text and HTML from our generator, not customer HTML). `assertHumanInitiatedClientReply` stays on this click. Workers never send.

**Inbox bubble**

**Outbound:** show the letter (greeting through closing), then the compact Gmail-style Pixofix signature when that email’s visible text contains one. Do not dump raw `*Name*` / URL lines in the bubble.

**Inbound:** the full visible body as Gmail plaintext, including the client’s own sign-off. Body type is `text-sm leading-5` Arial-like `#222`. After `--`, the client signature is italic `#5e5e5e` (URL-only lines stay roman). `*emphasis*` and `label <https://…>` / bare http(s) links are functional blue underlines (`#1155cc`, `target=_blank` `rel=noreferrer`). Modest blank-line gaps match Gmail’s text view without wasting thread height.

## Conversation CC

Gmail **Cc**, not a Client Contact of kind CC.

**Data (additive)**

- `TicketMessage.ccAddresses String[]` (default `[]`). `toAddresses` remains To.
- `GmailMessage.cc: string[]` from the `Cc` header. `sendReply` gains `cc?: string[]` and the RFC822 `Cc:` header.
- Ingest persists `cc`. Existing rows stay empty until new mail arrives; no backfill.

**Bubble**

If `ccAddresses` is non-empty after dropping the ticket mailbox, show compact chips (first few + **+N**). Omit the line when empty. Do not list the customer To on that line.

**Composer (public reply)**

- **To**, **From**, and **Cc** share one compact line (read-only To/From text; Cc chips with remove). **Add CC** expands an input below. Cap 20. Cannot add the sending mailbox or duplicate To. Reply still Gmails every chip.
- Opening the composer **Reply All**s the latest inbound: CC starts as that message’s To ∪ Cc, minus customer email and our mailbox.
- Internal notes: hide To/CC.

**Send** uses composer To + CC. Invalid CC is a plain-language error; nothing is sent.

## Layers

| Layer | Change |
|-------|--------|
| DB | `TicketMessage.ccAddresses String[]` |
| Gmail parse / send | `cc` on ingest and `Cc:` on `sendReply` |
| Domain | Quote strip in email-body; `parseReplySignature` in reply-signature (`OUTBOUND` via `splitVisibleEmail`); `gmailDisplayLines` for inbound Gmail plaintext (emphasis, http(s) links, `--` signature; `javascript:`/`data:`/`mailto:` never href); Reply All CC; signature text/HTML from name + designation |
| Actions | `replyToTicketAction` accepts CC; appends signature on send |
| UI | `ticket-thread.tsx` inbox (`InboundPlaintext` for inbound; `TicketReplySignature` on outbound only; `TicketAttachmentChip` after the body); `ticket-conversation-composer.tsx` composer; `ticket-reply-signature.tsx` on outbound bubbles and composer; CC chips |

Authorization unchanged: public reply still Admin or assignee; notes still view access. Do not weaken guards.

## Testing

- Unit: quote strip (wrapped `On … wrote:`, trailing `>` quotes, Original Message; keep greeting through sent signature), `splitVisibleEmail` (Gmail `Support@pixofix.com <…> *|* pixofix.com` block, generated Admin signature, inbound stays full plain text with signature null), `parseReplySignature` (`tests/unit/reply-signature.test.ts`), `gmailPlaintextParagraphs` (packed `Thanks,` / `--` client sign-off), `gmailDisplayLines` (client `--` italic signature, `Here <url>` link, `javascript:` / `data:` / `mailto:` not a href), signature builder (HTML divider `width:120px`), Reply All CC, Cc header parse. Pane height/scroll classes in `tests/unit/workspace-shell-layout.test.ts` (`gmailDisplayLines` / `#1155cc` / `#5e5e5e` / `target="_blank"`, `overflow-y-scroll`, `overscroll-contain`, shell `overflow-hidden` + `max-xl:min-h-[28rem]`, center footer `grid-rows-[minmax(0,1fr)_auto]` not `col-span-full`, `grid-rows-[auto_minmax(12rem,1fr)_auto]`, composer `max-h-52`, public-reply `resize-none`, **Minimize reply** / `empty:hidden` footer; forbids `max-xl:h-[min(80vh,48rem)]` and the First response needed strip). Tab first-paint `[current]` (no `sessionStorage` / `window` on first paint) is in the same file. Conversation header includes `statusBadgeTone(ticket.status)` beside priority.
- Integration: `sendReply` includes `Cc` and signature; empty typed body still rejected; notes still never Gmail.
- E2E: ticket detail shows left/right conversation, composer signature, CC chips, Minimize/Expand reply; inbound `--` client signature renders Gmail-style (`Here` link, no raw `*…*` / `<url>`); existing reply / macro / note paths still work.

## Out of scope

BCC, editing To, pronouns field, rewriting stored `textBody`, rendering inbound HTML, Support Desk / Views list layout, auto-send, field-changing macros, cmdk, DOMPurify. Email-file download and preview details live in the 09-03 attachments spec; this file does not reopen an editable To.
