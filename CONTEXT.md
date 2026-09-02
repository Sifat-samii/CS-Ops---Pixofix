# TUUO CS Ops

Last updated: 2026-09-02

Customer-support operations for TUUO. Roles are `ADMIN` and `CS_EXECUTIVE`.

## Language

**Clock-in**:
The moment a CS executive presses **Present**. It sets attendance status to Present and is the start of Worked Hours. Only a rostered CS executive who is not on approved leave and has not already signed off **that shift** may clock in. Login before Present is Idle. Every assigned shift needs its own Present. Admins do not clock in.
_Avoid_: Login, sign-in, auto-present

**Login** (attendance):
The first sign-in during that shift. Later sign-ins in the same shift do not change it.
_Avoid_: Clock-in, last active, session touch

**Sign-off**:
The moment a CS executive presses **Sign off**, or the server auto-signs them off 30 minutes after the shift (or after assigned overtime hours) with no overtime running. It is clock-out and the end of Worked Hours. One Present and one Sign off per shift; the day is then closed. Manual Sign off still blocks while they hold assigned tickets or a pending handover. Auto Sign off returns leftover tickets to the Queue.

**Overtime**:
Extra time after an assigned shift, one run per shift. Admin-assigned overtime auto-starts at shift end and stops when the assigned hours elapse. Self-started overtime is **Start Overtime** after the shift (`AUTO` / `PENDING` until Admin approves); minutes are written when the run ends. Running overtime for that shift keeps the executive Online and in the auto-assign pool. After assigned hours end, they become Idle and the 30-minute auto Sign off clock starts — there is no second Start Overtime on that shift.
_Avoid_: Treating Idle as overtime, carrying a run into the next assigned shift, requiring a second Start Overtime after assigned hours elapse

**Late**:
A flag after clock-in when Present is more than 15 minutes after shift start. The Late column stores the clock-in time. The tag includes duration (for example `Late 22m`). Until they clock in they stay Absent, not Late.
_Avoid_: Late as a status, marking Late before clock-in

**Absent**:
The default for a rostered CS executive who has not clocked in. Not auto-Present from the roster.

**Shift work date**:
The Asia/Dhaka calendar date on which a shift starts. An overnight Night shift from Sunday 23:00 to Monday 07:00 belongs to Sunday everywhere: roster live state, attendance, presence, leave/holiday checks, overtime, and handover timing.
_Avoid_: Re-keying an overnight shift to the after-midnight calendar date

**Left early**:
A flag after sign-off when Sign off is more than 15 minutes before shift end. The Left early column stores the sign-off time. The tag includes duration (for example `Left early 20m`).
_Avoid_: Early leave as a status, Left early before sign-off

**Worked Hours**:
Elapsed time from clock-in to sign-off. Blank until they sign off.

**Attendance idle time**:
Not tracked yet. The Idle column stays blank.

**Client**:
A TUUO support account (brand or studio) with contacts CS uses for mail. Identified by its internal name.
_Avoid_: Customer, ticket sender

**Internal name**:
The working name of a Client, unique in the directory (FN, Celtic, DD Ranchwear).
_Avoid_: Account ID, slug, company name

**Contact**:
A person on a Client. Kind is Point of contact, CC, or Internal CC.
_Avoid_: Customer, user

**House account**:
A Client flagged as a house account. Shown as a **House** pill.
_Avoid_: Internal account, VIP

**Customer** (ticket):
The person who emailed the support mailbox. Stored as `customerEmail` on a ticket. Not a Client record.
_Avoid_: Client

**Client mail**:
Mailbox `support@pixofix.com` (tests `support@pixofix.test`). Client communication and external order intake (Dropbox, Drive, and similar share links).
_Avoid_: Calling this the only support inbox

**Portal mail**:
Mailbox `orderdatadesh@gmail.com` (tests `orderdata@pixofix.test`). Pixofix portal orders and internal mail about those orders.
_Avoid_: Mixing portal senders into Client mail

**Work / Noise**:
Work is actionable tickets. Noise is auto-closed OOO, bounces, empty receipts, and **platform notifications** (monday.com, Frame.io, Microsoft, Dropbox noreply, and similar) that do **not** match a registered client POC/CC. Mail from a registered client or another potential client (a non-platform From address) stays Work, including share/delivery links in that mail. `gmail.com`, `outlook.com`, and `*.onmicrosoft.com` are not platforms.
_Avoid_: Auto-closing Dropbox share mail, treating gmail/outlook/onmicrosoft senders as platform Noise

**Workstream**:
Which desk a ticket belongs to. **Client support** is the `support@` client conversation. **Order desk** is the internal `cs.datadesh` / portal stream. Both appear on Support Desk and Ticket Views. Admin has **Client mail** and **Portal mail** views. Present / Online auto-assign stays client-support only. Stored as `Ticket.workstream`; it is not a status, a category, or a mailbox.
_Avoid_: Using mailbox or category to mean workstream, auto-assigning order-desk tickets into the Present load cap

**View**:
A named, saved filter and sort of tickets on Ticket Management (`/workspace/tickets`). Prebuilt views live in code; Admins create shared custom views from a name (the URL is generated). Rail counts describe the saved view; the table total includes extra URL filters. Executives only see assignment-scoped views. The left-rail heading is **Ticket Views** (no **Views** kicker). Admin also has a separate **Noise** section after every Ticket View.
_Avoid_: Calling Support Desk My Tickets or Claim queue a View, treating `view=mine` as a saved View, showing a Views kicker above Ticket Views, a **New tickets** system view (retired; slug `new-tickets` reserved)

**New Clients** (view):
The matched Client’s first work ticket, only while that Client account is at most 30 days old. Executives see only tickets assigned to them. Unmatched mail is not New Clients.
_Avoid_: Treating unmatched senders as new clients, using Client created-at without the first-ticket rule

**My Resolved** / **Resolved** (views):
Rows in status Solved (`RESOLVED`) or Closed. **My Resolved** is assigned to me (both roles). **Resolved** is team-wide and Admin-only. Table badges still say Solved / Closed.
_Avoid_: Naming these views Solved, hiding Closed from them

**Released** (view):
Admin-only. Currently unassigned live work that an executive returned with a release reason (`TicketRelease`). Leaves the view on Claim. Admin one-click Release does not appear here.
_Avoid_: Treating Admin Unassigned as Released, keeping claimed tickets in this view

**Noise emails** (view):
Admin-only section after Ticket Views. Ingest noise (`Ticket.actionable === false`) so it can be read and, when needed, answered on ticket detail. Still a ticket row for Gmail. Not work, not a `Ticket.tags` value, not excluded-sender skips, not unmatched-but-actionable mail.
_Avoid_: A second noise mailbox, writing noise into tags, dumping unmatched work into Noise

**Shift Play**:
The Support Desk home (`/workspace/support-desk`): shift blockers, then Recommended and Up next from live **My Tickets**, with an always-on right-hand **Claim** rail of unassigned live tickets. My Tickets and the Admin floor mix client-support and portal mail. The Claim rail uses Assignment’s Client / Portal switch (default Client). Admin also sees a floor strip that lists every active CS executive (including **Offline** when they have no live presence; Admins, disabled, and pending-activation stay off), **Recent releases**, and queue peek. Offline is desk-coverage only — not Messages or sidebar presence. Not Ticket Views and not the retired grouped dashboard.
_Avoid_: Dashboard, Views, grouped table, Live queue

**My Tickets**:
Live and waiting work assigned to the signed-in person, shown on Support Desk Shift Play. Not a saved View. Query `view=mine` is a deep link into Play.
_Avoid_: Mine, My queue, calling this a View

**Tag**:
A lowercase label on a ticket (`Ticket.tags`). Used as a view condition, a URL filter, and a bulk add/remove action on Ticket Views — not a Views table column. Not a category, mailbox, or workstream.
_Avoid_: Using category or project reference as if they were tags

**Type**:
Operator label for `Ticket.category`. Options: New order, Revision, Approval, Feedback, General communication, Internal communication. System notification and OOO / Bounce stay ingest-only and appear in Type only when the ticket already has that value.
_Avoid_: New order / Delivery, Retouching / Revision, putting noise types in the default Type list, calling Type a Zendesk Form

**Topic**:
Operator label for `Ticket.intakeChannel`: Email, Portal, External link.
_Avoid_: Calling this Type, treating mailbox as Topic

**Claim**:
A person assigns an unassigned ticket to themselves. Both an Admin and a CS executive may Claim. Assigning *another* person stays Admin-only, and automatic assignment never targets an Admin. Claiming a New ticket moves it to Open. Code still uses `takeTicket` / `view=mine`.
_Avoid_: Take as the button label, calling Admin assignment a Claim, self-assigning on someone else's behalf

**Claim-first**:
Executives may see Unassigned rows in order to Claim them; number and subject are not links. `assertTicketAccess` still denies an unclaimed ticket at detail.
_Avoid_: Take-first, linking unclaimed rows, treating Claim-first as a change to `assertTicketAccess`

**Claim rail**:
The right-hand Support Desk list of unassigned live tickets. Always shown, including while My Tickets is present. Uses Assignment’s Client / Portal switch (default Client; combined heading count). The executive heading is **Queue**; Admin copy is **Queue peek**. Claim-first and Present-gated stay.
_Avoid_: Hiding the rail when My Tickets is present, treating the rail as a saved View, pinning the rail to client-support only

**Release**:
Returning an assigned ticket to the unassigned queue. The current owner or any Admin may Release. It cancels that ticket's pending handover and tells the previous owner when an Admin did it. It never emails the Client. A CS executive must write a short reason (8–280 characters); that reason is stored as `TicketRelease` and shown on Activity, Admin notifications, and the Admin Support Desk **Recent releases** strip. Admin Release is one-click and writes no reason row. On ticket detail, Admin Release is **Unassigned** in the assignee dropdown. On Assignment, Admin returns a ticket by dropping it onto Queue (chrome **Drop to unassign**; no Release button; same one-click Admin path, no reason). Executives Release only from a Support Desk Play card — not from Ticket Views bulk actions or Assignment.
_Avoid_: Unassign as the operator name (Assignment drop hint is the exception), transfer, treating Release as a handover

**Follower**:
An explicit `TicketFollower` row. Only Admin add or remove, including themselves (Admin or CS executive). Admins see every ticket without being implicit followers. A follower-only executive may open, read, and add internal notes — not Claim, public reply, or field edits.
_Avoid_: Implicit Admin follower chips, treating Follow as assignment

**New** (ticket):
The initial status of a newly created ticket that has not been assigned or touched by an agent yet. Stored as `NEW`.
_Avoid_: In progress

**Open** (ticket):
The ticket is assigned to an agent who is actively working on the request. Stored as `OPEN`. There is no separate In progress status.
_Avoid_: In progress as a ticket status

**Pending** (ticket):
The support team is waiting for more information or a reply from the customer. Stored as `PENDING_CUSTOMER`. SLA is paused.
_Avoid_: Calling the database enum Pending

**On hold** (ticket):
The ticket is waiting on a resolution or input from an external third party who is not a support agent. Stored as `ON_HOLD`. SLA is paused. Optional in the workflow.
_Avoid_: Using On hold for waiting on the customer

**Project reference**:
Token from `Pixofix Ref:` / `Ref:` / `Order:` on a ticket. Related tickets share it. Not a merge of two different Gmail threads. A Closed ticket and its follow-up may share one Gmail thread; that is not a merge.
_Avoid_: Combining two Gmail threads into one ticket

**Follow-up ticket**:
A new ticket created when a Closed ticket gets an actionable customer reply (or an agent clicks Create follow-up). Same Gmail thread, new ticket number, linked by `followUpOfId`. Closed is not reopened.
_Avoid_: Reopening Closed, treating a follow-up as a merge

**Ticket number**:
The operator-facing id on a ticket (`Ticket.number`), not the internal UUID. Support-mailbox tickets are `S-1`, `S-2`… and stored as workstream `CLIENT_SUPPORT`. cs.datadesh / portal-mailbox tickets are `D-1`, `D-2`… and stored as workstream `ORDER_DESK`. Each mailbox stream has its own counter. `S-1` and `D-1` may both exist.
_Avoid_: Calling the UUID the ticket number, padding with zeros, mixing the two mailbox streams, calling this the Thread ID

**Thread ID**:
The Gmail conversation id on a ticket (`gmailThreadId`). A Closed ticket and its follow-up share one Thread ID and have different Ticket numbers.
_Avoid_: Calling the Ticket number the Thread ID, treating Thread ID as S-/D-

**Solved**:
UI label for ticket status `RESOLVED`. An actionable customer reply reopens that same ticket to Open. After four days Solved, a worker sets Closed. Solved still blocks sign-off.
_Avoid_: Calling the database enum Solved

**Internal note**:
A ticket message that is never sent via Gmail.
_Avoid_: Treating notes as customer replies, treating notes as Messages

**Messages**:
Internal text workspace for the CS floor: company-wide channels and 1:1 direct messages. Route `/workspace/messages`. Not Support Desk and not a ticket thread.
_Avoid_: Chat as the product name, treating this as email

**Channel**:
A named company-wide Messages room. Admin creates and archives it. Every ACTIVE user is a member.
_Avoid_: Private Slack-style channels, ticket queues

**Default-starred channel**:
A Messages channel that an Admin has placed in everyoneâ€™s Starred section by default. Each member may still override that choice for their own rail. Direct-message stars are always personal.
_Avoid_: Browser-only stars, treating an Adminâ€™s DM star as global

**Direct message**:
A 1:1 Messages conversation between two people. Not a group DM.
_Avoid_: Group DM, Slack Connect

**Presence status**:
The shared current operational state for a person: **Online**, **Busy**, **On Break**, **Absent** when rostered but not present, or **Idle** in blue when an executive is signed in outside their running assigned shift (or after Sign off). Overtime for that shift keeps them Online. Not signed in is Offline. Messages, handover, assignment, roster, attendance, and team surfaces all read this same state; modules do not keep separate chat/workspace statuses. Idle presence never creates attendance or makes the executive eligible for ticket assignment. Running overtime is Online and stays in the auto-assign pool. Support Desk **Desk coverage** may also show **Offline** when an active CS executive has no live presence; that label is floor-only and is not part of the shared presence set.
_Avoid_: A Messages-only online flag, deriving Busy from message activity, putting Offline on Messages or the sidebar

**Thread**:
Nested replies under one channel message. The channel timeline stays a list of root messages.
_Avoid_: Also send to channel, using threads in DMs

**Quote**:
An in-timeline reply that shows a snippet of another message in the same conversation.
_Avoid_: Forward

**Forward**:
Copy a Messages message into another channel or DM with an optional note.
_Avoid_: Quote, Gmail forward

**Mention**:
`@` plus a person, or `@all` for every member of that channel. `@all` is not used in DMs or thread replies.
_Avoid_: @channel, @here, @everyone as UI labels

**Handover**:
A batch of actionable assigned tickets offered by the outgoing executive to any other active CS executive. The compose dropdown shows each recipient with their published shift tag when they have one; unrostered people appear without a tag and stay selectable. Ownership changes only when the incoming executive presses **Accept**. A pending sent handover blocks manual Sign-off. Auto Sign off skips that block and returns leftover tickets to the Queue.
_Avoid_: Transfer on send, auto-accept, emailing the Client

**SOP**:
A native CS Ops procedure in `/sop`, run as a session-only guided checklist. Admin authors and publishes procedures; completing one does not mutate a ticket or send Gmail.
_Avoid_: Google Sheets, WhatsApp, Box, the old HTML SOP pack

**Support analytics**:
Read-only Admin metrics at `/analytics` over the last 7 or 30 days. Metrics summarize tickets and SLA events; they do not trigger workflow or email.
_Avoid_: Performance automation, customer outreach

**Leave History**:
Closed leave records at `/leave/history`. Admins see every executive; CS executives see only their own rows.

**Human-only client reply**:
Outbound Client email is allowed only after a signed-in human presses **Send reply** on ticket detail. Workers, ingest, AI, SLA, handover, SOP, and analytics never send Client email.
_Avoid_: Auto-ack, auto-response, background Gmail send

**Conversation CC**:
Gmail Cc on a ticket message (`TicketMessage.ccAddresses`). Shown as chips on inbox bubbles and editable in the public-reply composer. Opening Reply Alls the latest inbound To ∪ Cc, minus the customer and our mailbox. Cap 20. Not a Client Contact of kind CC.
_Avoid_: BCC, treating a Client Contact CC as Conversation CC, editing To

**Quoted history**:
Gmail reply quoting (`On … wrote:`, including wrapped headers, `-----Original Message-----`, and trailing `>` lines). This is the content behind Gmail’s three-dots trimmed-content control. Hidden from the visible inbox body; the stored `textBody` is not rewritten.
_Avoid_: Showing the full quoted thread in the bubble, rewriting stored mail

**Visible body**:
The greeting-through-signature of one ticket email (what Gmail shows before the three-dots). Inbound is Gmail plaintext, including the client’s own sign-off, with Gmail-style paragraph spacing (packed closings such as `Thanks,` and a `--` delimiter get a blank line). Display applies Gmail `*italic*`, `label <https://…>` / bare http(s) links, and italic grey `--` signatures from stored `textBody` — never inbound HTML. Outbound may show the Pixofix visual signature from that email’s text. The ticket workspace is always viewport-capped so this thread has a reserved row (at least 12rem) and scrolls independently; the composer is capped and may scroll on its own.
_Avoid_: Rendering inbound HTML, showing the Pixofix visual block on client mail, rewriting stored mail, scrolling the composer with the thread

**Reply signature**:
Branded Pixofix block appended only on **Send reply**. Name and designation come from the sender’s profile. Shown under the composer textarea. Outbound inbox bubbles parse that email’s visible text into the Gmail visual block (Gmail’s `Support@pixofix.com <…> *|* pixofix.com` plaintext and generated `support@pixofix.com | pixofix.com`). Inbound client mail stays Gmail plaintext (including the client’s own sign-off, with Gmail-styled `--` signatures and clickable http(s) links) and never uses that Pixofix visual block.
_Avoid_: Putting `*Name*` in the textarea, auto-sending, hiding the sent signature from the bubble, rendering a Pixofix Gmail signature block on inbound mail

