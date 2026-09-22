import type { NextConfig } from "next";

import { resolveAllowedDevOrigins } from "./lib/dev-origins";

const allowedDevOrigins = resolveAllowedDevOrigins();
const playwrightDistDir = `.next-e2e-${process.env.E2E_PORT ?? "3000"}`;
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
    : []),
];

const nextConfig: NextConfig = {
  allowedDevOrigins,
  distDir: process.env.PLAYWRIGHT === "1" ? playwrightDistDir : ".next",
  outputFileTracingExcludes: { "/*": ["./.data/**/*"] },
  experimental: {
    serverActions: {
      bodySizeLimit: "101mb",
      ...(process.env.NODE_ENV === "production"
        ? {}
        : { allowedOrigins: allowedDevOrigins }),
    },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: securityHeaders,
    },
    {
      source: "/api/:path*",
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    },
  ],
  redirects: async () => [
    { source: "/employee", destination: "/team/profile", permanent: false },
    {
      source: "/employee/profile",
      destination: "/team/profile",
      permanent: false,
    },
    {
      source: "/employee/user-management",
      destination: "/team/user-management",
      permanent: false,
    },
    {
      source: "/employee/profile/:employeeId",
      destination: "/team/profile/:employeeId",
      permanent: false,
    },
  ],
};

export default nextConfig;
