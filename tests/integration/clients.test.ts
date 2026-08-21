import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { CLIENT_ERRORS } from "../../lib/clients/domain/errors";
import {
  createClient,
  getClient,
  listClientTimeZones,
  listClients,
  updateClient,
} from "../../lib/clients/server/client-service";
import {
  importClientBatch,
  type ClientSeedRecord,
} from "../../scripts/import-clients";

describe("client directory", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, {
      migrationsPath: "prisma/migrations",
    });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("creates a client with nested contacts and lists it as complete", async () => {
    const created = await createClient(prisma, {
      internalName: " BG ",
      companyName: " Birdy Grey ",
      country: "USA",
      timeZone: "pst",
      notes: "",
      houseAccount: false,
      contacts: [
        {
          name: "Eve O'Connor",
          email: " Eve.OConnor@BirdyGrey.com ",
          kind: "POC",
        },
        {
          name: null,
          email: "danielle@pixofix.com",
          kind: "INTERNAL",
        },
      ],
    });

    expect(created).toMatchObject({
      internalName: "BG",
      companyName: "Birdy Grey",
      country: "USA",
      timeZone: "PST",
      complete: true,
      houseAccount: false,
    });
    expect(created.contacts).toEqual([
      expect.objectContaining({
        name: "Eve O'Connor",
        email: "eve.oconnor@birdygrey.com",
        kind: "POC",
      }),
      expect.objectContaining({
        email: "danielle@pixofix.com",
        kind: "INTERNAL",
      }),
    ]);

    const listed = await listClients(prisma, { search: "birdy" });
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(created.id);
    await expect(getClient(prisma, created.id)).resolves.toMatchObject({
      internalName: "BG",
    });
  });

  it("marks name-only accounts incomplete and filters them", async () => {
    await createClient(prisma, {
      internalName: "Hunny",
      contacts: [],
    });
    await createClient(prisma, {
      internalName: "FN",
      contacts: [{ name: "Demi", email: "demi@fashionnova.com", kind: "POC" }],
    });

    const incomplete = await listClients(prisma, { completeness: "incomplete" });
    expect(incomplete.map((client) => client.internalName)).toEqual(["Hunny"]);
    const complete = await listClients(prisma, { completeness: "complete" });
    expect(complete.map((client) => client.internalName)).toEqual(["FN"]);
  });

  it("rejects a duplicate internal name and skips existing rows on import", async () => {
    await createClient(prisma, { internalName: "AI", houseAccount: true });
    await expect(
      createClient(prisma, { internalName: "ai" }),
    ).rejects.toThrow(CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME);

    const seed: ClientSeedRecord[] = [
      {
        internalName: "AI",
        companyName: "Alpha Industries",
        country: "USA",
        timeZone: "EST",
        notes: null,
        houseAccount: true,
        contacts: [],
      },
      {
        internalName: "Celtic",
        companyName: "Celtic FC",
        country: "UK",
        timeZone: "BST",
        notes: null,
        houseAccount: false,
        contacts: [
          {
            name: "Michael Boyle",
            email: "mboyle@celticfc.co.uk",
            kind: "POC",
          },
        ],
      },
    ];

    await expect(importClientBatch(prisma, seed)).resolves.toEqual({
      imported: 1,
      skipped: 1,
    });
    await expect(prisma.client.count()).resolves.toBe(2);
    const original = await prisma.client.findUniqueOrThrow({
      where: { internalName: "AI" },
    });
    expect(original.companyName).toBeNull();
  });

  it("replaces contacts on update", async () => {
    const created = await createClient(prisma, {
      internalName: "BH",
      contacts: [
        { name: "Sean Pattison", email: "sean@blackhalo.com", kind: "POC" },
      ],
    });

    const updated = await updateClient(prisma, {
      id: created.id,
      internalName: "BH",
      companyName: "Black Halo",
      country: "USA",
      timeZone: "PST",
      houseAccount: false,
      contacts: [
        { name: "Sean Pattison", email: "sean@blackhalo.com", kind: "POC" },
        { name: "Laura", email: "laura@blackhalo.com", kind: "CC" },
      ],
    });

    expect(updated.companyName).toBe("Black Halo");
    expect(updated.contacts.map((contact) => contact.email)).toEqual([
      "sean@blackhalo.com",
      "laura@blackhalo.com",
    ]);
  });

  it("lists a slim timezone snapshot without contacts", async () => {
    await createClient(prisma, {
      internalName: "Hunny",
      country: "UK",
    });
    await createClient(prisma, {
      internalName: "BG",
      country: "USA",
      timeZone: "PST",
      contacts: [{ name: "Eve", email: "eve@birdygrey.com", kind: "POC" }],
    });

    await expect(listClientTimeZones(prisma)).resolves.toEqual([
      {
        id: expect.any(String),
        internalName: "BG",
        country: "USA",
        timeZone: "PST",
      },
      {
        id: expect.any(String),
        internalName: "Hunny",
        country: "UK",
        timeZone: null,
      },
    ]);
  });
});
