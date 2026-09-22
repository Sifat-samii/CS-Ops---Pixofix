# System audit — 2026-09-22

## Scope and evidence

Reviewed the Next.js application, Prisma schema and migrations, production
Compose topology, authentication and ticket paths, high-frequency polling, and
representative desktop and phone workspaces. The existing route and domain
specifications in `AGENTS.md` and `docs/superpowers/specs/` were the product
contract. Existing in-progress Gmail and attachment changes were retained.

Verification on this revision:

- `pnpm release:check` passed: lint, TypeScript, Prisma validation, 584 unit
  tests, 273 integration tests (3 skipped), 40 browser E2E tests, and a
  production build.
- After the final phone-header and tracing edits, `pnpm lint`,
  `pnpm typecheck`, `pnpm build`, and a focused desktop/phone browser visual
  check passed.
- `pnpm audit --audit-level moderate` reported no known vulnerabilities.
- `docker compose --env-file .env.example -f infra/compose.prod.yml config
  --quiet` passed with a temporary placeholder for required `AUTH_URL`.

## Changes made

| Area | Finding and correction |
| --- | --- |
| Dependencies | Upgraded Next.js, Prisma, and Vitest; locked patched transitive `mysql2`, `qs`, and `js-yaml` versions. The initial production dependency audit had 11 advisories. |
| Database | A leave overlap trigger could admit concurrent requests for one employee. The new migration serializes checks using the employee row lock. Prisma 7.10 changed unique-violation metadata, so form errors now recognize both field arrays and named indexes. |
| Authentication | Redirects now use the configured canonical `AUTH_URL` instead of a forwarded host supplied by the request. |
| Containers | A `.dockerignore` keeps local secrets and data outside the image context. The image runs the app as the `node` user; app and Redis health checks are defined. |
| Browser load | Hidden tabs stop desk and ticket unread refreshes; presence polling cannot overlap. |
| HTTP and UI | Production adds HSTS and API no-store headers. The phone header keeps complete page names visible and an accessible identity label while reducing its visual width. |
| Edge | `docs/runbooks/edge-security-and-capacity.md` records the Cloudflare tunnel, WAF, rate limit, caching, TLS, and scaling configuration appropriate to the single office host. |

## Operational work still required

- Apply the new migration and exercise a backup/restore drill against the real
  production PostgreSQL database. Tests cannot prove the state of that database.
- Configure and verify Cloudflare WAF, the credential-callback rate limit,
  cache bypass, TLS, and tunnel route in the Cloudflare account. The repository
  cannot activate account settings.
- Build and smoke-test the production container on a host with a running Docker
  engine. Only the Compose configuration could be validated here.
- The build succeeds but Turbopack still warns that the development-only local
  object store path matches many files under `.data`. The production Docker
  context excludes `.data`, and the output trace excludes it; the warning
  remains when building this local checkout with its populated `.data` tree.

No finite static or test audit can establish that every workflow is free of
bugs. The production launch checklist lists the remaining live-environment
acceptance checks.
