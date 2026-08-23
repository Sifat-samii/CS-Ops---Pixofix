import { expect, test } from "@playwright/test";

test("health reports database readiness and production dependency checks", async ({
  request,
}) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);

  const body = await response.json();
  expect(body.ready).toBe(true);
  expect(body.checks).toMatchObject({
    app: "ok",
    database: "ok",
    queues: { bullmqEnabled: expect.any(Boolean) },
    workerLastTickAt: null,
    gmail: expect.any(Array),
  });
  expect(["ok", "degraded"]).toContain(body.checks.ai);
});
