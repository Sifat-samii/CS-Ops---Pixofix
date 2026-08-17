# Database integration tests

`pnpm test:integration` always runs against an in-process PGlite PostgreSQL
database through `prisma-pglite-bridge`, the production `pg` protocol path, and
the official Prisma PostgreSQL adapter. It requires no Docker, server, or
database environment variable.

The suite applies the checked-in migrations from `prisma/migrations`, imports
the complete employee seed, and verifies transaction rollback after a later
database mutation fails. Vitest exits unsuccessfully if no integration tests
are discovered.

`TEST_DATABASE_URL` remains available for manual external PostgreSQL checks,
but the required automated integration suite never depends on it.
