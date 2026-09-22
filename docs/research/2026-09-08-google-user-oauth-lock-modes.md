# Google user-OAuth lock modes

Date: 2026-09-08  
Ticket: [Google user-OAuth lock modes](../../.scratch/always-on-gmail-ingest/issues/02-google-user-oauth-lock-modes.md)

## Sources

- [Using OAuth 2.0 to Access Google APIs — Refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)
- [gmail-pubsub.md](../runbooks/gmail-pubsub.md)
- [scripts/gmail-auth.ts](../../scripts/gmail-auth.ts)

## Findings

A refresh token can stop working when the user revokes the app, the token is unused for six months, the user changes the password **and** the token has Gmail scopes, the account exceeds the live-token cap (100 refresh tokens per Google account per OAuth client), time-based access expires, or an admin restricts the service. A GCP project with an **external** OAuth consent screen still in **Testing** issues refresh tokens that expire in **7 days** (unless only basic profile scopes). Google’s token endpoint then returns `invalid_grant`.

Google also states that user credentials should not be used for long-running server jobs when session-control policies can force re-auth; there is no way for the server to complete that challenge. This repo has no Workspace admin for domain-wide delegation, so both mailboxes stay on user refresh tokens.

`pnpm gmail:auth client|portal` is the only supported rewrite: loopback consent, new refresh token in `.env`, mailbox upsert, `users.watch`, new cursor. No worker, webhook, or browser session on a floor PC can mint a replacement token. A “verify it’s you” prompt on any signed-in Google session is outside the app; after it, the stored refresh token may already be dead until `gmail:auth` runs on the office server.

## Implication

Classify `invalid_grant` as `InvalidGrant`. Notify Admins. Do not advance the mailbox cursor on mailbox-level auth failure. After a human re-auths, catch up with `messages.list` since `lastSuccessfulSyncAt`.
