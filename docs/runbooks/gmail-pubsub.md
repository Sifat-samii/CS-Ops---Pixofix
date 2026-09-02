# Gmail Pub/Sub and watch renewal

Last updated: 2026-08-28

Live ingest uses Gmail `users.watch` → Pub/Sub push → `POST /api/webhooks/gmail` → worker `history.list`. Replies send through the same mailbox OAuth client.

## Google Cloud

1. Enable **Gmail API** and **Pub/Sub** on one GCP project.
2. Create an OAuth **Desktop** client. Scopes: `gmail.readonly` and `gmail.send`.
3. Consent screen: Portal mail is a consumer Gmail address (`orderdatadesh@gmail.com`). Add both mailbox owners as test users if the app is in Testing.
4. Create one Pub/Sub topic (example name `gmail-cs-ops`). Grant `roles/pubsub.publisher` to `gmail-api-push@system.gserviceaccount.com`.
5. Create a dedicated service account for Pub/Sub push authentication, grant Pub/Sub permission to mint its OIDC token, and select that service account on the **push** subscription to `https://<public-host>/api/webhooks/gmail`. Audience must be that exact HTTPS URL.
6. Set `GMAIL_PUSH_AUDIENCE` to the same URL and `GMAIL_PUSH_SERVICE_ACCOUNT_EMAIL` to the selected service account email. Issuer stays `https://accounts.google.com`. Production rejects requests unless the Google signature, audience, issuer, verified email, and exact service-account email all match.
7. Set `GMAIL_PUBSUB_TOPIC` to `projects/<project>/topics/<topic>`.

Cloudflare Tunnel is the public host on the office server. Do not expose Postgres.

## Connect each mailbox

Copy OAuth client id/secret into `.env`, then run once per mailbox on a machine where a browser can open:

```bash
pnpm gmail:auth client --show-refresh-token
pnpm gmail:auth portal --show-refresh-token
```

Run the one-time commands only in a private terminal: the explicit flag permits the refresh token to be displayed. Paste each token into `.env` (`GMAIL_CLIENT_MAIL_REFRESH_TOKEN` / `GMAIL_PORTAL_MAIL_REFRESH_TOKEN`), then clear any captured terminal logs. Restart **app** and **worker**. The command upserts `EmailMailbox`, starts `users.watch`, and stores the current `historyId`. It does **not** import old threads.

If a refresh token is already in `.env`, omit `--show-refresh-token`; the command skips consent and only renews watch without printing the token.

## Watch

The worker renews `users.watch` when `EmailSyncCursor.watchExpiry` is missing or within 24 hours. `maintainGmailMailboxes` runs every 60 seconds so it can also perform the dropped-push fallback; watch renewal itself remains throttled by the expiry check. Renewing does not advance `historyId`.

`/api/health` exposes each mailbox’s credential presence, `watchExpiry`, remaining `watchAgeHours`, last attempt/success timestamps, safe error category, and consecutive failure count under `checks.gmail`. It also reports durable event counts under `checks.emailEvents`.

The worker also runs `history.list` at most once per 60 seconds per mailbox (`GMAIL_FALLBACK_SYNC_MS`) so dropped Pub/Sub deliveries still ingest. Confirmed deleted-message 404s cannot block later mail. Other per-message failures leave the cursor in place for retry while valid later records are still persisted.

When Gmail expires a history cursor, the worker starts a new watch and reconciles messages since the last successful sync with a 24-hour overlap before advancing the cursor. Ticket and message uniqueness make the overlap idempotent.

`getGmailAdapter` returns `RealGmailAdapter` when that mailbox’s refresh token is set, otherwise `FakeGmailAdapter` (tests and local without tokens). Production throws if credentials are missing, so live ingest never runs through the fake adapter.

## Reconnect

See `mailbox-reconnect.md` if `history.list` returns 404 or the cursor is stale.
