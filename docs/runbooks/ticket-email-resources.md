# Ticket email resource repair

Last updated: 2026-11-04.

The resource panel derives links from original stored email bodies, preserving access
parameters. No Gmail call is made when a ticket opens. Historical attachment MIME metadata
and missing source references can be repaired separately without reingesting mail.

## Deploy

1. Keep `OUTBOUND_EMAIL_ENABLED=false` in app and worker environments.
2. Apply `20261103120000_ticket_email_resources` with `pnpm db:migrate`, using the app
   database's migration URL and no overriding test URL. Run `pnpm prisma:generate`
   before building the updated app. Restart the app and worker after generation so
   running processes use the new schema. This includes an already-running `pnpm dev`:
   its cached Prisma client can otherwise reject new attachment fields and prevent
   ticket details from loading.
3. Verify a representative ticket's Client/Our side tabs, links, source navigation,
   blocked-file states and **Not sent** labels.

## Dry-run and apply

```powershell
pnpm tickets:repair-resources --ticket TICKET_ID
pnpm tickets:repair-resources --apply --ticket TICKET_ID
pnpm tickets:repair-resources --apply
```

The first command is a dry-run. Without `--apply`, the command never writes database
changes. Each batch reports counts and a `nextCursor`. To run or resume a bounded batch:

```powershell
pnpm tickets:repair-resources --apply --batch-size 20 --batches 1
pnpm tickets:repair-resources --apply --after LAST_NEXT_CURSOR
```

Batch size is 1–100 tickets with stored files. Cursors are ticket IDs ordered ascending.
Rerunning a completed batch is safe: unchanged rows are not written again. Ctrl+C requests
a stop after the current batch. Reports contain IDs, counts and safe error categories,
never mail bodies, sharing URLs, OAuth tokens or credentials.

The repair refuses an enabled outbound-email environment and reads original Gmail
manifests only. It does not fetch attachment bytes, send messages, alter Gmail history
cursors, change ticket status/read cursors, create attachment objects, or delete records.
Held replies and internal notes do not require Gmail reads.

## Unverified files

Missing credentials, unavailable Gmail messages, conflicting source candidates, or absent
MIME matches leave file ownership unverified. The UI keeps these originals in a collapsed
list. It does not guess that an old file is from the client.
Legacy anonymous images with no verified MIME part or body-image evidence also remain
in this list, so unverified footer graphics do not reappear as thumbnails in the main tabs.
Repeated parts positively
identified as signature graphics may be marked DECORATIVE without assigning a source.

`updatedAttachments` means rows that would change in dry-run, or did change in apply mode.
`unmatchedAttachments` counts unresolved unlinked non-decorative files in that batch.
`unavailableMessages` counts source emails whose manifest could not be verified.
Retry a ticket after restoring mailbox credentials if needed; use the mailbox reconnect
runbook rather than changing Gmail cursors.
