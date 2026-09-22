# Backups and restore verification

## What to copy

- PostgreSQL volume or `pg_dump` of the application database.
- MinIO `private` and `quarantine` buckets.
- Redis AOF only if you need in-flight queue forensics. Ticket state lives in PostgreSQL.

Do not back up Ollama model caches as system-of-record data.

## Restore check

1. Restore PostgreSQL into a disposable database.
2. Restore MinIO buckets to a disposable instance.
3. Point a stopped worker at the disposable database.
4. Confirm ticket numbers, assignments, and attachment scan statuses match the backup inventory.
5. Confirm a signed-in agent can download one `CLEAN` ticket file through `GET /api/tickets/attachments/[id]` and is denied for `INFECTED`.
6. Do not restore onto production until that check passes.
