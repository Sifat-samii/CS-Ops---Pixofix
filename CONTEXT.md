# TUUO CS Ops

Last updated: 2026-08-24

Customer-support operations for TUUO. Roles are `ADMIN` and `CS_EXECUTIVE`.

## Language

**Clock-in**:
The moment a CS executive presses **Present**. It sets attendance status to Present and is the start of Worked Hours. Only a rostered CS executive who is not on approved leave and has not signed off may clock in. Admins do not clock in.
_Avoid_: Login, sign-in, auto-present

**Login** (attendance):
The first sign-in during that shift. Later sign-ins in the same shift do not change it.
_Avoid_: Clock-in, last active, session touch

**Sign-off**:
The moment a CS executive presses **Sign off**. It is clock-out and the end of Worked Hours. One Present and one Sign off per shift; the day is then closed.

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
Work is actionable tickets. Noise is auto-closed OOO, bounces, and empty receipts. Share/delivery mail is Work.
_Avoid_: Auto-closing Dropbox share mail

**Project reference**:
Token from `Pixofix Ref:` / `Ref:` / `Order:` on a ticket. Related tickets share it. Not a merge of Gmail threads.
_Avoid_: Combining two Gmail threads into one ticket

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
The shared current operational state for a person: **Online**, **Busy**, **On Break**, **Absent** when rostered but not present, or **Idle** in blue when an executive is signed in outside their running assigned shift. Messages, handover, assignment, roster, attendance, and team surfaces all read this same state; modules do not keep separate chat/workspace statuses. Idle presence never creates attendance or makes the executive eligible for ticket assignment.
_Avoid_: A Messages-only online flag, deriving Busy from message activity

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
A batch of actionable assigned tickets offered by the outgoing executive to an executive rostered on the next shift. Ownership changes only when the incoming executive presses **Accept**. A pending sent handover blocks Sign-off.
_Avoid_: Transfer on send, auto-accept, emailing the Client

**SOP**:
A native CS Ops procedure in `/sop`, run as a session-only guided checklist. Admin authors and publishes procedures; completing one does not mutate a ticket or send Gmail.
_Avoid_: Google Sheets, WhatsApp, Box, the old HTML SOP pack

**Notice**:
An in-app operational announcement. Admin manages notices at `/notice`; active pinned notices appear on Support Desk for both roles.
_Avoid_: Client email, Gmail broadcast, external notification

**Support analytics**:
Read-only Admin metrics at `/analytics` over the last 7 or 30 days. Metrics summarize tickets and SLA events; they do not trigger workflow or email.
_Avoid_: Performance automation, customer outreach

**Leave History**:
Closed leave records at `/leave/history`. Admin sees all executives; a CS executive sees only their own records.

**Human-only client reply**:
Outbound Client email is allowed only after a signed-in human presses **Send reply** on ticket detail. Workers, ingest, AI, SLA, handover, SOP, analytics, and notices never send Client email.
_Avoid_: Auto-ack, auto-response, background Gmail send

