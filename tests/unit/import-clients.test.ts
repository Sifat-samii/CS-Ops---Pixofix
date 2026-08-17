import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  parseClientsCsv,
  validateClientBatch,
} from "../../scripts/import-clients";

const SAMPLE_CSV = `Company Names,Client Name Internal Use,POC,Email ID,CC,Country,Time Zone,Note,Column 1,Column 2
Alpha Industries,AI,,,,USA,EST,House Account,,
Birdy Grey,BG,Eve O'Connor ,eve.oconnor@birdygrey.com,,USA,,Include danielle@pixofix.com,,
,Hunny,,,,,,,,
Black Halo,BH,Sean Pattison,sean@blackhalo.com,"laura@blackhalo.com
laurel@blackhalo.com",USA,PST,,,
Cubitts,CBTS,"Ben Hamilton",<ben.hamilton@cubitts.com>,Ryan Davren <ryan.davren@cubitts.com>,UK,BST,,,
`;

describe("client CSV import", () => {
  it("parses accounts, contacts, house-account flags, and internal CCs", () => {
    const records = parseClientsCsv(SAMPLE_CSV);

    expect(records).toHaveLength(5);

    const ai = records.find((record) => record.internalName === "AI");
    expect(ai).toMatchObject({
      companyName: "Alpha Industries",
      country: "USA",
      timeZone: "EST",
      houseAccount: true,
      notes: null,
      contacts: [],
    });

    const bg = records.find((record) => record.internalName === "BG");
    expect(bg?.contacts).toEqual([
      {
        name: "Eve O'Connor",
        email: "eve.oconnor@birdygrey.com",
        kind: "POC",
      },
      {
        name: null,
        email: "danielle@pixofix.com",
        kind: "INTERNAL",
      },
    ]);
    expect(bg?.notes).toBeNull();

    const hunny = records.find((record) => record.internalName === "Hunny");
    expect(hunny).toMatchObject({
      companyName: null,
      contacts: [],
      houseAccount: false,
    });

    const bh = records.find((record) => record.internalName === "BH");
    expect(bh?.contacts.map((contact) => contact.email)).toEqual([
      "sean@blackhalo.com",
      "laura@blackhalo.com",
      "laurel@blackhalo.com",
    ]);
    expect(bh?.contacts.map((contact) => contact.kind)).toEqual([
      "POC",
      "CC",
      "CC",
    ]);

    const cubitts = records.find((record) => record.internalName === "CBTS");
    expect(cubitts?.contacts).toEqual([
      {
        name: "Ben Hamilton",
        email: "ben.hamilton@cubitts.com",
        kind: "POC",
      },
      {
        name: "Ryan Davren",
        email: "ryan.davren@cubitts.com",
        kind: "CC",
      },
    ]);
    expect(cubitts?.country).toBe("UK");
  });

  it("rejects duplicate internal names in a batch", () => {
    expect(() =>
      validateClientBatch([
        {
          internalName: "FN",
          companyName: null,
          country: null,
          timeZone: null,
          notes: null,
          houseAccount: false,
          contacts: [],
        },
        {
          internalName: "FN",
          companyName: null,
          country: null,
          timeZone: null,
          notes: null,
          houseAccount: false,
          contacts: [],
        },
      ]),
    ).toThrow(/duplicate internal name/i);
  });

  it("parses the operational client contact seed", async () => {
    const csv = await readFile(
      new URL("../../data/seed/client-contacts.csv", import.meta.url),
      "utf8",
    );
    const records = parseClientsCsv(csv);
    expect(records.length).toBeGreaterThan(100);
    expect(records.find((record) => record.internalName === "AI")?.houseAccount).toBe(
      true,
    );
    expect(
      records.find((record) => record.internalName === "Fashion Pass")?.contacts.some(
        (contact) => contact.kind === "INTERNAL" && contact.email === "danielle@pixofix.com",
      ),
    ).toBe(true);
    expect(
      records.find((record) => record.internalName === "Hunny")?.contacts,
    ).toEqual([]);
  });
});
