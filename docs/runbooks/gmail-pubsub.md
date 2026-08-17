# Gmail Pub/Sub and watch renewal

Last updated: 2026-08-16

## Permissions

- Use one Google Workspace mailbox or user alias.
- Grant the least Gmail scopes required to read mail and send replies in the same thread.
- Create a Pub/Sub topic and an authenticated push subscription to `https://<public-host>/api/webhooks/gmail`.
- Set `GMAIL_PUSH_AUDIENCE` to that exact HTTPS URL.
- Allow only Google’s OIDC issuer (`https://accounts.google.com`) and the Pub/Sub service account.

## Watch

- `GmailAdapter.renewWatch` is on the contract (`lib/gmail/types.ts`). The
  current worker does not call it, and `getGmailAdapter()` still returns
  `FakeGmailAdapter`. Daily watch renewal is not implemented.
- Initial connection starts from the current mailbox cursor. Do not backfill historical mail.

## Reconnect

See `mailbox-reconnect.md` if `history.list` returns 404 or the cursor is stale.
