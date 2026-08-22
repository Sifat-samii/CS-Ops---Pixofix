# Mailbox reconnect

Use this when Gmail returns 404 for `history.list`, watch expiry lapses, or the office mailbox is rotated.

1. Confirm the `EmailMailbox` row matches the live address (`support@pixofix.com` or `orderdatadesh@gmail.com`).
2. Run `pnpm gmail:auth client` or `pnpm gmail:auth portal`. That recreates `users.watch` and **replaces** `EmailSyncCursor.historyId` with the new watch cursor. Mail in the gap is not imported.
3. Restart the worker.
4. Send a test message to that address and confirm one ticket appears on Support Desk.
5. Do not import historical threads. The worker records `NEEDS_FULL_SYNC` on 404 instead of inventing tickets.
