import { defineConfig } from "@playwright/test";

const e2ePort = process.env.E2E_PORT ?? "3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: `http://127.0.0.1:${e2ePort}`,
    trace: "on-first-retry",
  },
  webServer: {
    command:
      "node --require ./tests/e2e/windows-node-user-shim.cjs ./node_modules/tsx/dist/cli.mjs tests/e2e/test-server.ts",
    url: `http://127.0.0.1:${e2ePort}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      E2E_PORT: e2ePort,
      NODE_OPTIONS: [
        process.env.NODE_OPTIONS,
        "--require=./tests/e2e/windows-node-user-shim.cjs",
      ]
        .filter(Boolean)
        .join(" "),
    },
  },
});
