# Mailbox reconnect

Use this when Gmail returns 404 for `history.list`, watch expiry lapses, or the office mailbox is rotated.

1. Confirm the mailbox row in PostgreSQL matches the Workspace address.
2. Clear or replace `EmailSyncCursor.historyId` only after a bounded full-sync decision. The worker records `NEEDS_FULL_SYNC` instead of inventing tickets.
3. Recreate the Gmail `watch` against the Pub/Sub topic.
4. Send a test message to the support address and confirm one ticket appears.
5. Do not import historical threads.
