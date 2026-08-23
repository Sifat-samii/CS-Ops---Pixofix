import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { seedSopProcedures } from "../../lib/sop/server/sop-seed";
import {
  createProcedure,
  deleteProcedure,
  getProcedure,
  listProcedures,
  reorderSteps,
  updateProcedure,
  upsertScenario,
  upsertStep,
} from "../../lib/sop/server/sop-service";

const admin = { id: "admin", role: "ADMIN" as const };

describe("SOP procedure service", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("creates a procedure that is available through list and detail reads", async () => {
    const created = await createProcedure(prisma, {
      actor: admin,
      code: "SOP-CS-90",
      title: "Test intake",
      description: "A test procedure.",
      roleTag: "CS Executive",
      categoryTag: "COMMUNICATION",
      published: true,
    });

    await expect(
      listProcedures(prisma, { publishedOnly: true }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: created.id,
        code: "SOP-CS-90",
        title: "Test intake",
        scenarios: [],
      }),
    ]);
    await expect(getProcedure(prisma, created.id)).resolves.toMatchObject({
      code: "SOP-CS-90",
      categoryTag: "COMMUNICATION",
      published: true,
    });
  });

  it("updates procedure metadata and applies published search filters", async () => {
    const created = await createProcedure(prisma, {
      actor: admin,
      code: "SOP-CS-91",
      title: "Draft delivery",
    });
    await createProcedure(prisma, {
      actor: admin,
      code: "SOP-CS-92",
      title: "Other procedure",
      published: true,
    });

    await updateProcedure(prisma, {
      actor: admin,
      procedureId: created.id,
      title: "Published delivery",
      published: true,
      sortOrder: 2,
    });

    const rows = await listProcedures(prisma, {
      search: "delivery",
      publishedOnly: true,
    });
    expect(rows.map(({ code, title }) => ({ code, title }))).toEqual([
      { code: "SOP-CS-91", title: "Published delivery" },
    ]);
  });

  it("rejects executive writes and lets Admin delete a procedure", async () => {
    await expect(
      createProcedure(prisma, {
        actor: { id: "executive", role: "CS_EXECUTIVE" },
        code: "SOP-CS-93",
        title: "Forbidden",
      }),
    ).rejects.toThrow("FORBIDDEN");
    const created = await createProcedure(prisma, {
      actor: admin,
      code: "SOP-CS-94",
      title: "Delete me",
    });

    await deleteProcedure(prisma, {
      actor: admin,
      procedureId: created.id,
    });

    await expect(getProcedure(prisma, created.id)).rejects.toThrow();
  });

  it("creates, updates, and reorders scenarios and steps", async () => {
    const procedure = await createProcedure(prisma, {
      actor: admin,
      code: "SOP-CS-95",
      title: "Nested content",
    });
    const scenario = await upsertScenario(prisma, {
      actor: admin,
      procedureId: procedure.id,
      name: "Before starting",
    });
    const first = await upsertStep(prisma, {
      actor: admin,
      scenarioId: scenario.id,
      title: "Open the ticket",
      appPath: "/workspace/support-desk",
    });
    const second = await upsertStep(prisma, {
      actor: admin,
      scenarioId: scenario.id,
      title: "Send the reply",
      priority: "CRITICAL",
    });

    await upsertScenario(prisma, {
      actor: admin,
      procedureId: procedure.id,
      scenarioId: scenario.id,
      name: "Before delivery",
    });
    await upsertStep(prisma, {
      actor: admin,
      scenarioId: scenario.id,
      stepId: first.id,
      title: "Review the ticket",
      appPath: "/workspace/tickets",
    });
    await reorderSteps(prisma, {
      actor: admin,
      scenarioId: scenario.id,
      stepIds: [second.id, first.id],
    });

    const stored = await getProcedure(prisma, procedure.id);
    expect(stored.scenarios).toEqual([
      expect.objectContaining({
        name: "Before delivery",
        steps: [
          expect.objectContaining({ title: "Send the reply", sortOrder: 0 }),
          expect.objectContaining({
            title: "Review the ticket",
            appPath: "/workspace/tickets",
            sortOrder: 1,
          }),
        ],
      }),
    ]);
  });

  it("idempotently seeds the four published CS Ops procedures", async () => {
    await seedSopProcedures(prisma);
    await seedSopProcedures(prisma);

    const rows = await listProcedures(prisma, { publishedOnly: true });
    expect(rows.map(({ code }) => code)).toEqual([
      "SOP-CS-01",
      "SOP-CS-02",
      "SOP-CS-03",
      "SOP-CS-04",
    ]);
  });
});
