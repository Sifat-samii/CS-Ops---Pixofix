# CS Ops SOP content (system-native)

Date: 2026-08-23  
Last updated: 2026-09-02  
Status: Approved content for seed — **not** a copy of `team_sops.html`  
Prerequisite: Shift ticket handover shipped (`/workspace/handover`)

Source of workflow requirements: `team_sops.html` (manual Sheets / WhatsApp / Box process).  
Every step below names a **CS Ops screen and action**. Human-only client email is unchanged: outbound mail only via **Send reply** on ticket detail.

Roles: `ADMIN` authors/publishes. `CS_EXECUTIVE` runs wizards. Both can open the library.

---

## SOP-CS-01 — New ticket intake

**Code:** `SOP-CS-01`  
**Role tag:** CS Executive  
**Category tags:** `NEW_ORDER`, `COMMUNICATION`  
**Guidance:** Show on ticket detail when `needsFirstResponse(ticket)` is true.  
**Rule:** If you confirm a client deadline on the ticket, you own follow-through until the ticket is CLOSED or an incoming executive has **Accepted** a handover that includes it.

### Scenario: On ticket arrival

1. **Open Support Desk → My Tickets / Unassigned**  
   Open `/workspace/support-desk`. Read the newest unassigned or assigned thread in full. Do not skim.
2. **Confirm ticket identity**  
   Check customer email, subject, category, mailbox (Client vs Portal). If the client directory match is missing, leave it and continue — do not invent a client.
3. **Claim or confirm assignment**  
   If unassigned and you will work it, use **Claim**. If Admin assigned it, it is already on My Tickets. Code still uses `takeTicket`.

### Scenario: First response

4. **Draft the acknowledgment**  
   Use First response / Insert suggested reply if present. Edit in the reply box. Never send AI text unreviewed.
5. **Send reply**  
   Click **Send reply** so Gmail sends as this ticket’s mailbox. A ticket without first response is not acknowledged.
6. **Do not promise a time yet**  
   If the client asked for a deadline, wait until you can set `clientDueAt` / label from a real commitment. Vague “soon” is not a confirmation.

### Scenario: Timeline and ownership

7. **Set client due when confirmed**  
   After you know a real time, record it on the ticket (client due fields). Specific time only.
8. **Internal note if blocked**  
   If you need production/ops input, add an **internal note** on the ticket and/or message the colleague in `/workspace/messages`. Do not use WhatsApp as the system of record.
9. **Move work forward**  
   Keep status **Open** while you are working it. Keep it assigned to you until CLOSED or handed off with acknowledgment.

---

## SOP-CS-02 — Delivery and close

**Code:** `SOP-CS-02`  
**Role tag:** CS Executive  
**Category tags:** `NEW_ORDER`, `REVISION`  
**Guidance:** Show when ticket is actionable, assigned, status is `OPEN`, and/or `clientDueAt` is set.  
**Rule:** The job is done only when the client has received files or an answer **via Send reply** and the ticket is **CLOSED** (or handed off and Accepted). RESOLVED is not sign-off-complete.

### Scenario: Before the deadline

1. **Filter My Tickets by due / SLA**  
   On Support Desk Shift Play, watch ticket clocks and client due. On ticket detail, watch SLA and client due. Check at shift start and one hour before a confirmed due.
2. **Chase blockers internally**  
   If work is stuck, internal note + Messages. Do not wait for the deadline to pass.
3. **Warn the client before the deadline**  
   If delivery will miss, **Send reply** with a specific new time before the original due passes.

### Scenario: Delivering

4. **Verify files on the ticket**  
   Attachments (CLEAN) and file links match what the client sent or requested.
5. **Send delivery reply immediately**  
   **Send reply** with links/attachments. Do not leave processed work sitting on My Tickets.
6. **Set RESOLVED only after the client has the delivery**  
   Then close when no further action is needed. If the client asks for revision, keep or reopen the same thread — do not start a shadow job in a spreadsheet.

### Scenario: Close

7. **Close the ticket**  
   Status **CLOSED** when the thread is finished.
8. **Revision is still this ticket**  
   Inbound revision on the same Gmail thread stays on this ticket. Log the new ask in an internal note if needed.

---

## SOP-CS-03 — Files on tickets

**Code:** `SOP-CS-03`  
**Role tag:** CS Executive  
**Category tags:** `NEW_ORDER`, `REVISION`  
**Guidance:** Show when the ticket has attachments or file links.  
**Rule:** File count in must match file count out before a delivery reply. Missing files: internal note immediately, not after processing.

### Scenario: Receiving files

1. **Open ticket assets**  
   On ticket detail, review attachments and file links. Confirm scan status CLEAN before download.
2. **Record gaps**  
   If files are missing or unnamed wrongly, internal note + reply to client only if CS must ask the client (human Send reply).
3. **Keep status Open**  
   When production work has started, keep the ticket assigned.

### Scenario: After processing

4. **Upload or link processed files on the same ticket**  
   Do not park files only in Box with no ticket record.
5. **Notify if you are not the assignee**  
   Use Messages or an internal note so the assignee can **Send reply**.
6. **Assignee sends the client delivery**  
   Only the human assignee (or whoever holds the ticket) sends the client email.

---

## SOP-CS-04 — Shift handover in CS Ops

**Code:** `SOP-CS-04`  
**Role tag:** All CS executives  
**Category tags:** none (not matched on ticket detail)  
**Guidance:** Link from account menu, `/sop`, and `/workspace/handover`. Never as the primary ticket-detail SOP.  
**Rule:** You cannot sign off until every assigned actionable ticket is **CLOSED** or included in a handover the incoming executive has **Accepted**. Submitting a handover is not enough.

### Scenario: Before leaving (outgoing)

1. **Review Support Desk → My Tickets**  
   Every actionable non-closed ticket must be finished or selected for handover.
2. **Open Handover**  
   Go to `/workspace/handover`. Select any other active CS executive in **Employee** (published shift tag when rostered; unrostered people stay selectable). Fill: completed / needs action / urgent / client commitments.
3. **Submit and wait**  
   Status shows **Waiting for acknowledgment**. Tickets stay on your My Tickets until Accept.
4. **Do not sign off yet**  
   Header Sign off stays blocked until Accept (or you CLOSED everything). If declined, fix and resubmit or close tickets.
5. **Cancel only if you will finish the work yourself**  
   Cancel PENDING if you are staying on or Admin will reassign.

### Scenario: On arrival (incoming)

6. **Open Handover inbox first**  
   Before taking new unassigned tickets, read pending handovers addressed to you.
7. **Accept or Decline**  
   Accept takes assignment. Decline with a reason returns the batch to the sender.
8. **Work handed-off tickets first**  
   Oldest open / soonest client due first. Then **Claim** unassigned work if capacity allows.

---

## Seed mapping

| code | title | published | sortOrder | categoryTag | clientTag |
|------|-------|-----------|-----------|-------------|-----------|
| SOP-CS-01 | New ticket intake | true | 1 | NEW_ORDER | null |
| SOP-CS-02 | Delivery and close | true | 2 | REVISION | null |
| SOP-CS-03 | Files on tickets | true | 3 | NEW_ORDER | null |
| SOP-CS-04 | Shift handover in CS Ops | true | 4 | null | null |

SOP-CS-01 matcher also treats `COMMUNICATION` as a secondary category match in `matchSopProcedures` (include if ticket.category is NEW_ORDER or COMMUNICATION). SOP-CS-02 also matches NEW_ORDER when `clientDueAt` is set. SOP-CS-04 never returned by ticket matcher.

## Wizard UX

Port interaction from `Decision tree.html` viewer: progress, checkbox gate, next, complete screen. Session-only completion. Show `ruleText` on the last step. Optional `appPath` on steps for a “Open in CS Ops” link (`/workspace/support-desk`, `/workspace/handover`, `/workspace/messages`).
