# Ticket email resources: Client and Our side

Approved: 2026-11-03. Implemented: 2026-11-04.

This supersedes the ticket-wide Attachments cabinet and legacy-file handling in
[the email attachments design](2026-09-03-ticket-email-attachments-design.md).
Authenticated CLEAN-only streaming, existing permissions, and the no-email gate remain unchanged.

## Product behavior

The Attachments app shows **Client** (INBOUND) and **Our side** (OUTBOUND) tabs.
Client is the initial tab; the selected side is remembered per ticket for the session.
Held outbound replies belong to Our side with **Not sent**. Internal notes are not emails
and do not appear in these tabs. Their existing conversation files remain available.

Each side lists compact Files followed by Links, newest email first. Counts describe the
complete side before searching. Clean PNG/JPEG files have small lazy thumbnails and
on-demand previews; other clean types download. Unclean files show their name and blocked
state. Source sender/date and View email connect each resource to the conversation.
Repeated links have one row per side with all source emails. Same-name files are not
merged unless they represent the same original MIME part of the same message.

Useful attached files, inline body screenshots/references, authored HTTP(S) links, and
remote body-image links are resources. Signature/footer images, social icons, trackers,
and repeated quoted content are excluded. Filename and size alone do not justify hiding
a file. Inbound email text remains plaintext; original HTML is only parsed on the server.
Shared-link query parameters and fragments must survive extraction.

## Data and extraction

Attachment retains nullable Gmail part ID, Content-ID and Content-Disposition plus
`emailResourceKind` (`FILE`, `BODY_IMAGE`, `DECORATIVE`, `UNKNOWN`). Existing rows default
to UNKNOWN. Gmail ingest preserves metadata even for rejected/scanner-failed files.
Explicit application uploads are FILE. The shared classifier parses inert HTML with
parse5 and uses actual body/signature/quoted context, including CID associations.

Ticket detail builds `TicketEmailResources` from message direction and original stored
plaintext/HTML. The model contains safe file/link descriptors and email provenance, not
HTML or object-store keys. Detail loading does not call Gmail or fetch remote resources.
Email bubble chips use the same decorative-file filter; visible email signatures and
internal-note file behavior are preserved.

## Historical compatibility

Existing tickets need a metadata repair, described in
[the resource repair runbook](../../runbooks/ticket-email-resources.md).
Original Gmail manifests can verify an old file's source only when filename, MIME type,
size and ticket identify an unambiguous source part. Ambiguous files remain in the
collapsed **Older files — source unverified** list without thumbnails or side claims.
Legacy images whose role remains UNKNOWN and which have neither a verified MIME part ID
nor a Content-ID also stay in this list, even if a legacy message reference exists.
Positive body-image evidence or explicit FILE classification keeps useful images in their
normal side; a filename/size guess never removes them.
The repair retains message records, attachment rows, scan state and stored bytes.
Unavailability of Gmail never blocks reading a ticket.

## Decisions

The approved approach derives resources from existing messages, retaining MIME metadata
for image classification. A separate persisted resource index is unnecessary for this
panel and would add another synchronization contract. A filename-only display filter
cannot reliably distinguish deliverables from signatures or restore historical provenance.

Email sending remains disabled (`OUTBOUND_EMAIL_ENABLED=false`). Opening resources,
repairing metadata, previewing, copying links, and searching never send customer email.
