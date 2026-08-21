# TUUO CS Ops

Last updated: 2026-08-22

Customer-support operations for TUUO. Roles are `ADMIN` and `CS_EXECUTIVE`.

## Language

**Clock-in**:
The moment a CS executive presses **Present**. It sets attendance status to Present and is the start of Working time. Only a rostered CS executive who is not on approved leave and has not signed off may clock in. Admins do not clock in.
_Avoid_: Login, sign-in, auto-present

**Login** (attendance):
The first sign-in during that shift. Later sign-ins in the same shift do not change it.
_Avoid_: Clock-in, last active, session touch

**Sign-off**:
The moment a CS executive presses **Sign off**. It is clock-out and the end of Working time. One Present and one Sign off per shift; the day is then closed.

**Late**:
A flag after clock-in when Present is more than 15 minutes after shift start. The Late column stores the clock-in time. The tag includes duration (for example `Late 22m`). Until they clock in they stay Absent, not Late.
_Avoid_: Late as a status, marking Late before clock-in

**Absent**:
The default for a rostered CS executive who has not clocked in. Not auto-Present from the roster.

**Left early**:
A flag after sign-off when Sign off is more than 15 minutes before shift end. The Left early column stores the sign-off time. The tag includes duration (for example `Left early 20m`).
_Avoid_: Early leave as a status, Left early before sign-off

**Working**:
Elapsed time from clock-in to sign-off. Blank until they sign off.

**Idle**:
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

**Direct message**:
A 1:1 Messages conversation between two people. Not a group DM.
_Avoid_: Group DM, Slack Connect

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
