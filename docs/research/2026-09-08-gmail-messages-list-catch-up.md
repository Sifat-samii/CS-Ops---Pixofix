# Gmail messages.list catch-up limits

Date: 2026-09-08  
Ticket: [Gmail messages.list catch-up limits](../../.scratch/always-on-gmail-ingest/issues/01-gmail-messages-list-catch-up-limits.md)

## Sources

- [users.messages.list](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list)
- [Search and filter messages](https://developers.google.com/workspace/gmail/api/guides/filtering)
- [Synchronize clients with Gmail](https://developers.google.com/workspace/gmail/api/guides/sync)
- [users.history.list](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list)
- [Gmail API usage limits](https://developers.google.com/workspace/gmail/api/reference/quota)

## Findings

`users.messages.list` returns only `id` and `threadId`. `maxResults` defaults to 100 and caps at 500. Further pages use `nextPageToken`. The `q` parameter uses Gmail search-box syntax, including `after:YYYY/MM/DD` and epoch `after:<seconds>`. This repo already queries `after:${epoch} in:anywhere`.

Quota (official): `messages.list` costs 5 units, `messages.get` 20, `messages.attachments.get` 20, `history.list` 2, `watch` 100. Per-user-per-project cap is 6,000 units per minute. About 50 full `messages.get` calls per tick stay well under that cap even with a few attachment fetches. Google recommends truncated exponential backoff on time-based quota errors.

`history.list` records are typically available for at least one week and sometimes only a few hours. An out-of-range `startHistoryId` returns HTTP 404; Google requires a full sync via `messages.list`, not a retry of the same history id.

## Chunking recommendation

Process at most 50 pending Gmail records per `syncMailbox` call. Skip ids already on `TicketMessage` or `GmailIngestRetry` before `getMessage`. Do not advance `historyId` or `lastSuccessfulSyncAt` until every listed id is ingested, skipped as a confirmed 404, or queued for retry. The next poll re-lists from the same cursor and continues. Worker heartbeat must run at the start of the tick so a 50-record pass cannot freeze liveness.
