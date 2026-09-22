# Edge security and capacity

Last updated: 2026-09-22

This deployment has one office server, one Next.js app, and one worker. The
public path is browser HTTPS → Cloudflare edge (TLS, WAF, CDN) → outbound
Cloudflare Tunnel → `app:3000` on the private Compose network. PostgreSQL,
Redis, MinIO, ClamAV, and Ollama have no production port mappings. Gmail and
other worker egress use the host's outbound network, not the inbound tunnel.

## Configure the Cloudflare zone

These settings live in the Cloudflare account and cannot be applied by the
repository's Compose file. Record the zone, tunnel, rule IDs, owner, and test
results in the deployment change record.

1. Publish only the canonical hostname from `AUTH_URL` through the tunnel to
   `http://app:3000`. Keep direct inbound connections to the office server
   closed. Enable the edge certificate, Always Use HTTPS, and a modern minimum
   TLS version. The HTTPS connection ends at the Cloudflare edge; the tunnel
   leg is encrypted, and the final `cloudflared` → app hop is HTTP inside the
   private Compose network. The zone SSL mode does not change that local hop.
2. Enable the available Cloudflare managed WAF ruleset and review mitigated
   requests after launch. Challenge or block suspicious browser traffic, but
   do not challenge `POST /api/webhooks/gmail`: Google Pub/Sub cannot solve a
   browser challenge. That endpoint validates its OIDC push token in the app.
3. Add an edge rate limit for `POST /api/auth/callback/credentials` on the
   canonical hostname. Start with a per-IP limit that tolerates a shared office
   NAT (for example 60 requests in 5 minutes), review traffic, then tune the
   action and threshold. Keep the PostgreSQL per-employee lockout (5 failed
   attempts in 15 minutes) as the independent application control. Do not
   apply the login threshold to authenticated 10-second polling endpoints or
   the Gmail webhook.
4. Do not enable Cache Everything on this hostname. Add a Cache Rule to bypass
   caching for application HTML, `/api/*`, and auth traffic. Allow only
   immutable `/_next/static/*` assets to use normal CDN caching. Check that
   two different users never receive the same cached protected response;
   inspect `CF-Cache-Status` and `Set-Cookie` on sign-in and ticket routes.
5. Verify the public `/api/health` readiness status, the worker heartbeat and
   Gmail sync ages, and an actual inbound message to each mailbox. Tunnel
   connectivity alone does not prove the application route is healthy.

The production build sets HSTS; deploy it only behind the canonical HTTPS
`AUTH_URL`. Its API
responses are marked `private, no-store`. Auth redirects also use `AUTH_URL`
instead of accepting a forwarded host as their destination in production.

## Capacity decisions

- The tunnel is the ingress reverse proxy. The app's Route Handlers and
  Server Actions are its API surface; a separate API gateway has no current
  routing or authentication role. An outbound forward proxy is only needed if
  office egress policy requires one.
- A load balancer in front of this one app on this one host cannot provide
  host-level availability. The present server, database, Redis, object store,
  and tunnel container share a failure domain. Backups and restore drills in
  `backups.md` are required; 99.9% availability cannot be demonstrated from
  this topology alone.
- For a second origin host, first provide shared durable PostgreSQL and object
  storage, coordinate Next.js caches/invalidation across app instances, hold
  `AUTH_SECRET` and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` constant, budget the
  sum of all `DATABASE_POOL_MAX` values, and verify worker singleton/idempotent
  jobs. Then use tunnel replicas or Cloudflare Load Balancer health checks for
  origin failover. Load-test ticket reads, search, attachment uploads, and
  10-second polling before choosing instance counts.

References: [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/),
[WAF managed rules](https://developers.cloudflare.com/waf/get-started/),
[rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/),
[Cache Rules](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/),
[Tunnel HTTPS origins](https://developers.cloudflare.com/tunnel/troubleshooting/https-origins/),
and [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting).
