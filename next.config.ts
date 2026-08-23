import type { NextConfig } from "next";

import { resolveAllowedDevOrigins } from "./lib/dev-origins";

const allowedDevOrigins = resolveAllowedDevOrigins();
const playwrightDistDir = `.next-e2e-${process.env.E2E_PORT ?? "3000"}`;

const nextConfig: NextConfig = {
  allowedDevOrigins,
  distDir: process.env.PLAYWRIGHT === "1" ? playwrightDistDir : ".next",
  ...(process.env.NODE_ENV === "production"
    ? {}
    : {
        experimental: {
          serverActions: {
            allowedOrigins: allowedDevOrigins,
          },
        },
      }),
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
