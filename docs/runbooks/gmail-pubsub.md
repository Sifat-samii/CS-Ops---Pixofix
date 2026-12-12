# Gmail Pub/Sub and watch renewal

Last updated: 2026-11-02

Live ingest uses Gmail `users.watch` → Pub/Sub push → `POST /api/webhooks/gmail` as a **faster path**. The worker poll (`history.list` / catch-up `messages.list`) is the path that must keep mail moving. Replies send through the same mailbox OAuth client.

Portal mailbox ingest is **paused** (`mailboxIngestEnabled`): webhook events for portal addresses are dropped, watch/sync skips that mailbox, and no new `ORDER_DESK` tickets are created. Leave portal credentials in `.env` if they exist; do not expect portal tickets until the separate order flow. Outbound Gmail is separately gated by `OUTBOUND_EMAIL_ENABLED` (default off).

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

Never sign into `support@pixofix.com` or `orderdatadesh@gmail.com` / `cs.datadesh@gmail.com` on floor Admin or executive PCs. Refresh tokens live only in the office-server `.env`. Only an Admin on that server may run `pnpm gmail:auth`. A “verify it’s you” prompt on a floor browser cannot repair ingest.

Copy OAuth client id/secret into `.env`, then run once per mailbox **on the office server** where a browser can open:

```bash
pnpm gmail:auth client --show-refresh-token
pnpm gmail:auth portal --show-refresh-token
```

Run the one-time commands only in a private terminal: the explicit flag permits the refresh token to be displayed. Paste each token into `.env` (`GMAIL_CLIENT_MAIL_REFRESH_TOKEN` / `GMAIL_PORTAL_MAIL_REFRESH_TOKEN`), then clear any captured terminal logs. Restart **app** and **worker**. The command upserts `EmailMailbox`, starts `users.watch`, and stores the current `historyId`. After a healthy token, the worker catch-up lists messages since `lastSuccessfulSyncAt` (24-hour overlap) so mail from a stall is not skipped.

If a refresh token is already in `.env`, omit `--show-refresh-token`; the command skips consent and only renews watch without printing the token.

## Watch

The worker renews `users.watch` when `EmailSyncCursor.watchExpiry` is missing or within 24 hours. `maintainGmailMailboxes` runs every 60 seconds so it can also perform the dropped-push fallback; watch renewal itself remains throttled by the expiry check. Renewing does not advance `historyId`.

`/api/health` exposes each mailbox’s credential presence, `watchExpiry`, remaining `watchAgeHours`, last attempt/success timestamps, safe error category, and consecutive failure count under `checks.gmail`. It also reports durable event counts under `checks.emailEvents`.

The worker also runs `history.list` at most once per 60 seconds per mailbox (`GMAIL_FALLBACK_SYNC_MS`) so dropped Pub/Sub deliveries still ingest. Confirmed deleted-message 404s cannot block later mail. Other per-message failures write `GmailIngestRetry` and do not freeze later mail. The mailbox cursor advances only when every listed id is ingested, confirmed missing, or queued for retry. Active Admins are notified when `lastError` is set and `lastSuccessfulSyncAt` is older than five minutes, or on `InvalidGrant`.

When Gmail expires a history cursor, the worker starts a new watch and reconciles messages since the last successful sync with a 24-hour overlap before advancing the cursor. The same catch-up runs after mailbox-level failures and when `history.list` advances `historyId` with no `messagesAdded` (Gmail can move the cursor without listing a message). Ticket and message uniqueness make the overlap idempotent.

`getGmailAdapter` returns `RealGmailAdapter` when that mailbox’s refresh token is set, otherwise `FakeGmailAdapter` (tests and local without tokens). Production throws if credentials are missing, so live ingest never runs through the fake adapter.

## Reconnect

See `mailbox-reconnect.md` if `history.list` returns 404 or the cursor is stale.
