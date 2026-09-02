import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { AuthorizationError } from "../../lib/auth/guards";
import { SYSTEM_TICKET_VIEWS } from "../../lib/tickets/domain/views";
import { ingestInboundEmail, takeTicket } from "../../lib/tickets/server/ticket-service";
import { releaseTicket } from "../../lib/tickets/server/assignment-service";
import {
  createTicketView,
  deleteTicketView,
  listTicketViews,
  listTicketViewsWithCounts,
  listTicketsForView,
  reorderTicketViews,
  resolveTicketView,
  updateTicketView,
} from "../../lib/tickets/server/view-service";

describe("ticket views service", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => bridge.resetDb());

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("enforces executive scope and rejects inaccessible saved conditions", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "8302");
    const other = await createUser(prisma, "CS_EXECUTIVE", "8303");
    const mine = await createSeedTicket(prisma, mailbox.id, "scope-mine", "scope-m1");
    const others = await createSeedTicket(
      prisma,
      mailbox.id,
      "scope-others",
      "scope-m2",
    );
    await takeTicket(prisma, { ticketId: mine.id, actor: executive });
    await takeTicket(prisma, { ticketId: others.id, actor: other });

    const hidden = await createTicketView(prisma, {
      actor: admin,
      slug: "team-all",
      name: "Team all",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
      sort: "NEWEST",
    });

    await expect(
      resolveTicketView(prisma, {
        actor: executive,
        slug: hidden.slug,
      }),
    ).rejects.toThrow(/inaccessible/i);

    const wrongAssignee = await createTicketView(prisma, {
      actor: admin,
      slug: "wrong-assignee",
      name: "Wrong assignee",
      conditions: {
        assignmentScope: "ME",
        assigneeId: other.id,
        work: "WORK_ONLY",
      },
      sort: "NEWEST",
    });
    await expect(
      resolveTicketView(prisma, {
        actor: executive,
        slug: wrongAssignee.slug,
      }),
    ).rejects.toThrow(/inaccessible/i);
  });

  it("supports work-only, noise-only, and both without collapsing both into work-only", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const work = await createSeedTicket(prisma, mailbox.id, "work-only", "w-1");
    await createSeedTicket(prisma, mailbox.id, "noise-only", "n-1", {
      subject: "Out of Office",
      textBody: "Away this week",
      autoSubmitted: "auto-replied",
    });

    const both = await createTicketView(prisma, {
      actor: admin,
      slug: "both",
      name: "Both",
      conditions: { assignmentScope: "ALL", work: "BOTH" },
      sort: "NEWEST",
    });
    const noise = await createTicketView(prisma, {
      actor: admin,
      slug: "noise",
      name: "Noise",
      conditions: { assignmentScope: "ALL", work: "NOISE_ONLY" },
      sort: "NEWEST",
    });

    const bothRows = await listTicketsForView(prisma, {
      actor: admin,
      slug: both.slug,
    });
    const noiseRows = await listTicketsForView(prisma, {
      actor: admin,
      slug: noise.slug,
    });

    expect(bothRows.rows.map((row) => row.id)).toContain(work.id);
    expect(bothRows.rows.some((row) => row.actionable === false)).toBe(true);
    expect(noiseRows.rows.every((row) => row.actionable === false)).toBe(true);
  });

  it("applies exact needs-first-response predicate and intersects with narrower live status", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const openPending = await createSeedTicket(prisma, mailbox.id, "need-open", "nf-1", {
      status: "OPEN",
      firstRespondedAt: null,
      actionable: true,
    });
    await createSeedTicket(prisma, mailbox.id, "need-pending", "nf-2", {
      status: "PENDING_CUSTOMER",
      firstRespondedAt: null,
      actionable: true,
    });
    await createSeedTicket(prisma, mailbox.id, "need-resolved", "nf-3", {
      status: "RESOLVED",
      firstRespondedAt: null,
      actionable: true,
    });
    await createSeedTicket(prisma, mailbox.id, "need-responded", "nf-4", {
      status: "OPEN",
      firstRespondedAt: new Date("2026-08-29T10:00:00.000Z"),
      actionable: true,
    });

    const view = await createTicketView(prisma, {
      actor: admin,
      slug: "need-open-only",
      name: "Needs first response open",
      conditions: {
        assignmentScope: "ALL",
        work: "WORK_ONLY",
        needsFirstResponse: true,
        statuses: ["OPEN", "RESOLVED"],
      },
      sort: "NEWEST",
    });

    const listed = await listTicketsForView(prisma, { actor: admin, slug: view.slug });
    expect(listed.rows.map((row) => row.id)).toEqual([openPending.id]);
  });

  it("supports tags any/all across both workstreams", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const row = await createSeedTicket(prisma, mailbox.id, "tag-client", "tag-1");
    await prisma.ticket.update({
      where: { id: row.id },
      data: {
        tags: ["urgent", "vip"],
      },
    });
    const excludedOrder = await createSeedTicket(prisma, mailbox.id, "tag-order", "tag-2");
    await prisma.ticket.update({
      where: { id: excludedOrder.id },
      data: {
        tags: ["urgent", "vip"],
        workstream: "ORDER_DESK",
      },
    });

    const view = await createTicketView(prisma, {
      actor: admin,
      slug: "tags-any-all",
      name: "Tags",
      conditions: {
        assignmentScope: "ALL",
        work: "WORK_ONLY",
        tagsAny: ["urgent"],
        tagsAll: ["vip"],
      },
      sort: "NEWEST",
    });

    const listed = await listTicketsForView(prisma, { actor: admin, slug: view.slug });
    expect(listed.rows.map((entry) => entry.id).sort()).toEqual(
      [row.id, excludedOrder.id].sort(),
    );
    expect(listed.total).toBe(2);

    const withCounts = await listTicketViewsWithCounts(prisma, { actor: admin });
    const counted = withCounts.views.find((entry) => entry.slug === view.slug);
    expect(counted?.baseCount).toBe(2);
  });

  it("splits Client mail and Portal mail for Admin", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const client = await createSeedTicket(prisma, mailbox.id, "mail-client", "mc-1");
    const portal = await createSeedTicket(prisma, mailbox.id, "mail-portal", "mp-1");
    await prisma.ticket.update({
      where: { id: portal.id },
      data: { workstream: "ORDER_DESK" },
    });

    const clientListed = await listTicketsForView(prisma, {
      actor: admin,
      slug: "client-mail",
    });
    const portalListed = await listTicketsForView(prisma, {
      actor: admin,
      slug: "portal-mail",
    });
    const allOpen = await listTicketsForView(prisma, {
      actor: admin,
      slug: "all-open",
    });

    expect(clientListed.rows.map((entry) => entry.id)).toEqual([client.id]);
    expect(portalListed.rows.map((entry) => entry.id)).toEqual([portal.id]);
    expect(allOpen.rows.map((entry) => entry.id).sort()).toEqual(
      [client.id, portal.id].sort(),
    );
  });

  it("combines saved conditions with URL overrides by narrowing only and clamps pagination", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    for (let index = 0; index < 4; index += 1) {
      const ticket = await createSeedTicket(prisma, mailbox.id, `page-${index}`, `page-${index}`);
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: {
          tags: index % 2 === 0 ? ["followup"] : ["other"],
          priority: index % 2 === 0 ? "HIGH" : "LOW",
          createdAt: new Date("2026-08-28T00:00:00.000Z"),
        },
      });
    }

    const view = await createTicketView(prisma, {
      actor: admin,
      slug: "narrow",
      name: "Narrow",
      conditions: {
        assignmentScope: "ALL",
        work: "WORK_ONLY",
        priorities: ["HIGH", "LOW"],
      },
      sort: "NEWEST",
    });

    const listed = await listTicketsForView(prisma, {
      actor: admin,
      slug: view.slug,
      overrides: {
        priority: "HIGH",
        tag: "followup",
        sort: "OLDEST",
        page: -20,
        pageSize: 200,
      },
    });
    expect(listed.page).toBe(1);
    expect(listed.pageSize).toBe(50);
    expect(listed.total).toBe(2);
    expect(listed.pageCount).toBe(1);
    expect(listed.rows.every((entry) => entry.priority === "HIGH")).toBe(true);

    const unresolved = await resolveTicketView(prisma, {
      actor: admin,
      slug: view.slug,
      overrides: { priority: "CRITICAL" },
    });
    expect(unresolved.effectiveFilter.priorities).toEqual([]);
  });

  it("uses saved view sort when override sort is missing or empty", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const newer = await createSeedTicket(prisma, mailbox.id, "sort-newer", "sort-1");
    const older = await createSeedTicket(prisma, mailbox.id, "sort-older", "sort-2");
    await prisma.ticket.update({
      where: { id: newer.id },
      data: { createdAt: new Date("2026-08-29T12:00:00.000Z") },
    });
    await prisma.ticket.update({
      where: { id: older.id },
      data: { createdAt: new Date("2026-08-29T10:00:00.000Z") },
    });
    const oldestView = await createTicketView(prisma, {
      actor: admin,
      slug: "oldest-default-sort",
      name: "Oldest sort",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
      sort: "OLDEST",
    });

    const noOverride = await listTicketsForView(prisma, {
      actor: admin,
      slug: oldestView.slug,
    });
    const emptyOverride = await listTicketsForView(prisma, {
      actor: admin,
      slug: oldestView.slug,
      overrides: { sort: "" },
    });

    expect(noOverride.rows.map((row) => row.id)).toEqual([older.id, newer.id]);
    expect(emptyOverride.rows.map((row) => row.id)).toEqual([older.id, newer.id]);
  });

  it("applies work override only as a narrowing intersection", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const work = await createSeedTicket(prisma, mailbox.id, "int-work", "int-1");
    const noise = await createSeedTicket(prisma, mailbox.id, "int-noise", "int-2", {
      subject: "Out of Office",
      textBody: "Away",
      autoSubmitted: "auto-replied",
    });

    const both = await createTicketView(prisma, {
      actor: admin,
      slug: "int-both",
      name: "Both",
      conditions: { assignmentScope: "ALL", work: "BOTH" },
      sort: "NEWEST",
    });
    const workOnly = await createTicketView(prisma, {
      actor: admin,
      slug: "int-work-only",
      name: "Work only",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
      sort: "NEWEST",
    });
    const noiseOnly = await createTicketView(prisma, {
      actor: admin,
      slug: "int-noise-only",
      name: "Noise only",
      conditions: { assignmentScope: "ALL", work: "NOISE_ONLY" },
      sort: "NEWEST",
    });

    const bothAsWork = await listTicketsForView(prisma, {
      actor: admin,
      slug: both.slug,
      overrides: { work: "WORK_ONLY" },
    });
    const bothAsNoise = await listTicketsForView(prisma, {
      actor: admin,
      slug: both.slug,
      overrides: { work: "NOISE_ONLY" },
    });
    const workTryingNoise = await listTicketsForView(prisma, {
      actor: admin,
      slug: workOnly.slug,
      overrides: { work: "NOISE_ONLY" },
    });
    const noiseTryingWork = await listTicketsForView(prisma, {
      actor: admin,
      slug: noiseOnly.slug,
      overrides: { work: "WORK_ONLY" },
    });

    expect(bothAsWork.rows.map((row) => row.id)).toContain(work.id);
    expect(bothAsWork.rows.some((row) => row.id === noise.id)).toBe(false);
    expect(bothAsNoise.rows.map((row) => row.id)).toContain(noise.id);
    expect(bothAsNoise.rows.some((row) => row.id === work.id)).toBe(false);
    expect(workTryingNoise.rows.every((row) => row.actionable)).toBe(true);
    expect(noiseTryingWork.rows.every((row) => !row.actionable)).toBe(true);
  });

  it("enforces Admin-only CRUD, reserved slug checks, duplicate checks, and reorder", async () => {
    const admin = await createUser(prisma, "ADMIN", "8301");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "8302");

    await expect(
      createTicketView(prisma, {
        actor: executive,
        slug: "exec-view",
        name: "Exec",
        conditions: { assignmentScope: "ME", work: "WORK_ONLY" },
        sort: "NEWEST",
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createTicketView(prisma, {
        actor: admin,
        slug: "all-open",
        name: "Collision",
        conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
        sort: "NEWEST",
      }),
    ).rejects.toThrow(/reserved/i);

    const created = await createTicketView(prisma, {
      actor: admin,
      slug: "ops-priority",
      name: "Ops priority",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY", priorities: ["HIGH"] },
      sort: "NEWEST",
    });

    await expect(
      createTicketView(prisma, {
        actor: admin,
        slug: "ops-priority",
        name: "Duplicate",
        conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
        sort: "NEWEST",
      }),
    ).rejects.toThrow(/already exists/i);

    const updated = await updateTicketView(prisma, {
      actor: admin,
      id: created.id,
      name: "Ops high",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY", priorities: ["CRITICAL"] },
      sort: "PRIORITY_HIGH",
    });
    expect(updated.name).toBe("Ops high");

    await reorderTicketViews(prisma, {
      actor: admin,
      idsInOrder: [created.id],
    });

    await expect(
      deleteTicketView(prisma, { actor: admin, id: "missing-ticket-view-id" }),
    ).rejects.toThrow("Ticket view not found.");

    await deleteTicketView(prisma, { actor: admin, id: created.id });
    await expect(prisma.ticketView.findUnique({ where: { id: created.id } })).resolves.toBeNull();
  });

  it("keeps capacity bounded under concurrent creates", async () => {
    const admin = await createUser(prisma, "ADMIN", "8301");
    const maxCustomViews = 40 - SYSTEM_TICKET_VIEWS.length;
    for (let index = 0; index < maxCustomViews - 1; index += 1) {
      await createTicketView(prisma, {
        actor: admin,
        slug: `cap-seed-${index}`,
        name: `Cap seed ${index}`,
        conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
        sort: "NEWEST",
      });
    }

    const raceClient = new PrismaClient({ adapter: bridge.adapter });
    try {
      const [a, b] = await Promise.allSettled([
        createTicketView(prisma, {
          actor: admin,
          slug: "cap-race-a",
          name: "Cap race A",
          conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
          sort: "NEWEST",
        }),
        createTicketView(raceClient, {
          actor: admin,
          slug: "cap-race-b",
          name: "Cap race B",
          conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
          sort: "NEWEST",
        }),
      ]);

      const fulfilled = [a, b].filter((entry) => entry.status === "fulfilled");
      const rejected = [a, b].filter((entry) => entry.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      const rejectedMessage =
        rejected[0]?.status === "rejected"
          ? (rejected[0].reason as Error).message
          : "";
      expect(rejectedMessage).toMatch(/limit reached/i);
      await expect(prisma.ticketView.count()).resolves.toBe(maxCustomViews);
    } finally {
      await raceClient.$disconnect();
    }
  });

  it("rejects update, delete, and reorder for executives", async () => {
    const admin = await createUser(prisma, "ADMIN", "8301");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "8302");
    const created = await createTicketView(prisma, {
      actor: admin,
      slug: "exec-reject-update",
      name: "Exec reject",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
      sort: "NEWEST",
    });

    await expect(
      updateTicketView(prisma, {
        actor: executive,
        id: created.id,
        name: "Nope",
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      deleteTicketView(prisma, {
        actor: executive,
        id: created.id,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      reorderTicketViews(prisma, {
        actor: executive,
        idsInOrder: [created.id],
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("handles malformed persisted JSON safely", async () => {
    const admin = await createUser(prisma, "ADMIN", "8301");
    await prisma.ticketView.create({
      data: {
        slug: "broken-json",
        name: "Broken",
        conditions: { statuses: "OPEN", work: "WORK_ONLY" },
        sort: "NEWEST",
        createdById: admin.id,
      },
    });

    const views = await listTicketViews(prisma, { actor: admin });
    expect(views.some((view) => view.slug === "broken-json")).toBe(false);

    await expect(
      resolveTicketView(prisma, {
        actor: admin,
        slug: "broken-json",
      }),
    ).rejects.toThrow(/invalid/i);
  });

  it("lists new system views in per-role rail order with Noise after custom views", async () => {
    const admin = await createUser(prisma, "ADMIN", "8301");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "8302");
    await createTicketView(prisma, {
      actor: admin,
      slug: "vip-hold",
      name: "VIP hold",
      conditions: { assignmentScope: "ALL", work: "WORK_ONLY" },
      sort: "NEWEST",
    });

    const adminViews = await listTicketViews(prisma, { actor: admin });
    expect(adminViews.map((view) => view.slug)).toEqual([
      "all-open",
      "unassigned",
      "client-mail",
      "portal-mail",
      "new-clients",
      "resolved",
      "released",
      "my-open",
      "my-pending",
      "my-resolved",
      "vip-hold",
      "noise-emails",
    ]);
    expect(adminViews.find((view) => view.slug === "noise-emails")?.railGroup).toBe(
      "NOISE",
    );
    expect(
      adminViews.filter((view) => view.slug !== "noise-emails").every(
        (view) => view.railGroup === "TICKET",
      ),
    ).toBe(true);

    const executiveViews = await listTicketViews(prisma, { actor: executive });
    expect(executiveViews.map((view) => view.slug)).toEqual([
      "my-open",
      "my-pending",
      "following",
      "new-clients",
      "my-resolved",
    ]);
    expect(executiveViews.some((view) => view.railGroup === "NOISE")).toBe(false);

    await expect(
      resolveTicketView(prisma, { actor: executive, slug: "client-mail" }),
    ).rejects.toThrow(/inaccessible/i);
    await expect(
      resolveTicketView(prisma, { actor: executive, slug: "portal-mail" }),
    ).rejects.toThrow(/inaccessible/i);
    await expect(
      resolveTicketView(prisma, { actor: executive, slug: "released" }),
    ).rejects.toThrow(/inaccessible/i);
    await expect(
      resolveTicketView(prisma, { actor: executive, slug: "noise-emails" }),
    ).rejects.toThrow(/inaccessible/i);
    await expect(
      resolveTicketView(prisma, { actor: admin, slug: "new-tickets" }),
    ).rejects.toThrow(/not found/i);
  });

  it("filters New Clients, Resolved, Released, and Noise emails", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "8301");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "8302");
    const freshClient = await prisma.client.create({
      data: {
        internalName: "Fresh Studio",
        createdAt: new Date(),
        contacts: {
          create: {
            email: "fresh-first@example.com",
            kind: "POC",
          },
        },
      },
    });
    const staleClient = await prisma.client.create({
      data: {
        internalName: "Old Studio",
        createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
        contacts: {
          create: {
            email: "stale-first@example.com",
            kind: "POC",
          },
        },
      },
    });

    const freshFirst = await createSeedTicket(
      prisma,
      mailbox.id,
      "fresh-first",
      "fresh-first-m",
    );
    const freshSecond = await createSeedTicket(
      prisma,
      mailbox.id,
      "fresh-second",
      "fresh-second-m",
      { subject: "Second ticket" },
    );
    await prisma.ticket.update({
      where: { id: freshSecond.id },
      data: { clientId: freshClient.id, customerEmail: "fresh-first@example.com" },
    });
    await prisma.ticket.update({
      where: { id: freshFirst.id },
      data: { clientId: freshClient.id, customerEmail: "fresh-first@example.com" },
    });
    const staleFirst = await createSeedTicket(
      prisma,
      mailbox.id,
      "stale-first",
      "stale-first-m",
    );
    await prisma.ticket.update({
      where: { id: staleFirst.id },
      data: { clientId: staleClient.id, customerEmail: "stale-first@example.com" },
    });
    const unmatched = await createSeedTicket(
      prisma,
      mailbox.id,
      "unmatched-new",
      "unmatched-new-m",
    );
    const solved = await createSeedTicket(
      prisma,
      mailbox.id,
      "solved-work",
      "solved-work-m",
      { status: "RESOLVED" },
    );
    const closed = await createSeedTicket(
      prisma,
      mailbox.id,
      "closed-work",
      "closed-work-m",
      { status: "CLOSED" },
    );
    const noise = await createSeedTicket(
      prisma,
      mailbox.id,
      "noise-ooo",
      "noise-ooo-m",
      { subject: "Out of office", autoSubmitted: "auto-replied" },
    );
    const released = await createSeedTicket(
      prisma,
      mailbox.id,
      "released-work",
      "released-work-m",
    );
    await takeTicket(prisma, { ticketId: released.id, actor: executive });
    await releaseTicket(prisma, {
      ticketId: released.id,
      actor: executive,
      reason: "Need coverage on the next shift.",
    });
    await takeTicket(prisma, { ticketId: solved.id, actor: executive });
    await takeTicket(prisma, { ticketId: freshFirst.id, actor: executive });

    const newClients = await listTicketsForView(prisma, {
      actor: admin,
      slug: "new-clients",
    });
    expect(newClients.rows.map((row) => row.id)).toEqual([freshFirst.id]);
    expect(newClients.rows.map((row) => row.id)).not.toContain(unmatched.id);

    const execNewClients = await listTicketsForView(prisma, {
      actor: executive,
      slug: "new-clients",
    });
    expect(execNewClients.rows.map((row) => row.id)).toEqual([freshFirst.id]);

    const resolved = await listTicketsForView(prisma, {
      actor: admin,
      slug: "resolved",
    });
    expect(resolved.rows.map((row) => row.id).sort()).toEqual(
      [solved.id, closed.id].sort(),
    );

    const myResolved = await listTicketsForView(prisma, {
      actor: executive,
      slug: "my-resolved",
    });
    expect(myResolved.rows.map((row) => row.id)).toEqual([solved.id]);

    const releasedView = await listTicketsForView(prisma, {
      actor: admin,
      slug: "released",
    });
    expect(releasedView.rows.map((row) => row.id)).toEqual([released.id]);

    await takeTicket(prisma, { ticketId: released.id, actor: admin });
    const afterClaim = await listTicketsForView(prisma, {
      actor: admin,
      slug: "released",
    });
    expect(afterClaim.rows.map((row) => row.id)).toEqual([]);

    const noiseView = await listTicketsForView(prisma, {
      actor: admin,
      slug: "noise-emails",
    });
    expect(noiseView.rows.map((row) => row.id)).toEqual([noise.id]);
    const allOpen = await listTicketsForView(prisma, {
      actor: admin,
      slug: "all-open",
    });
    expect(allOpen.rows.map((row) => row.id)).not.toContain(noise.id);
    expect(allOpen.rows.map((row) => row.id)).not.toContain(solved.id);
  });
});

function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId: string,
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `${role} ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "gmail-test",
    },
  });
}

function inbound(
  mailboxId: string,
  thread: string,
  message: string,
  overrides: Partial<{
    subject: string;
    textBody: string;
    autoSubmitted: string;
  }> = {},
) {
  return {
    mailboxId,
    gmailThreadId: thread,
    gmailMessageId: message,
    subject: overrides.subject ?? "Need help",
    customerEmail: `${thread}@example.com`,
    fromAddress: `${thread}@example.com`,
    toAddresses: ["support@pixofix.test"],
    textBody: overrides.textBody ?? "Please help",
    autoSubmitted: overrides.autoSubmitted,
    sentAt: new Date("2026-08-29T09:00:00.000Z"),
  };
}

async function createSeedTicket(
  prisma: PrismaClient,
  mailboxId: string,
  thread: string,
  message: string,
  overrides: Partial<{
    subject: string;
    textBody: string;
    autoSubmitted: string;
    status: "NEW" | "OPEN" | "PENDING_CUSTOMER" | "ON_HOLD" | "RESOLVED" | "CLOSED";
    firstRespondedAt: Date | null;
    actionable: boolean;
  }> = {},
) {
  const created = await ingestInboundEmail(
    prisma,
    inbound(mailboxId, thread, message, {
      subject: overrides.subject,
      textBody: overrides.textBody,
      autoSubmitted: overrides.autoSubmitted,
    }),
  );

  if (
    overrides.status !== undefined ||
    overrides.firstRespondedAt !== undefined ||
    overrides.actionable !== undefined
  ) {
    await prisma.ticket.update({
      where: { id: created.ticket.id },
      data: {
        status: overrides.status,
        firstRespondedAt: overrides.firstRespondedAt,
        actionable: overrides.actionable,
      },
    });
  }

  return prisma.ticket.findUniqueOrThrow({ where: { id: created.ticket.id } });
}
