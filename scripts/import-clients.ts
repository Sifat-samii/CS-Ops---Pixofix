import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { PrismaClient } from "../generated/prisma/client";
import {
  normalizeClientCountry,
  normalizeClientTimeZone,
  normalizeOptionalClientText,
  parseAddressList,
  parseClientNotes,
  requireInternalName,
  tryNormalizeClientEmail,
  type ClientContactKind,
} from "../lib/clients/domain/normalize";
import { createPrismaClient } from "../lib/prisma";

export type ClientSeedContact = {
  name: string | null;
  email: string | null;
  kind: ClientContactKind;
};

export type ClientSeedRecord = {
  internalName: string;
  companyName: string | null;
  country: string | null;
  timeZone: string | null;
  notes: string | null;
  houseAccount: boolean;
  contacts: ClientSeedContact[];
};

const EXPECTED_HEADER = [
  "Company Names",
  "Client Name Internal Use",
  "POC",
  "Email ID",
  "CC",
  "Country",
  "Time Zone",
  "Note",
  "Column 1",
  "Column 2",
];

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];

    if (quoted) {
      if (character === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (character !== "\r") {
      field += character;
    }
  }

  if (quoted) {
    throw new Error("Unterminated quoted CSV field");
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((current) => current.some((value) => value.trim() !== ""));
}

function optionalName(value: string | null | undefined): string | null {
  const trimmed = collapseWhitespace(value ?? "");
  return trimmed === "" ? null : trimmed;
}

function addContact(
  contacts: ClientSeedContact[],
  contact: ClientSeedContact,
): void {
  if (!contact.name && !contact.email) {
    return;
  }
  const duplicate = contacts.some(
    (existing) =>
      existing.kind === contact.kind &&
      existing.email === contact.email &&
      existing.name === contact.name,
  );
  if (duplicate) {
    return;
  }
  contacts.push(contact);
}

function parseClientRow(columns: string[]): ClientSeedRecord | null {
  const [
    companyNameRaw = "",
    internalNameRaw = "",
    pocRaw = "",
    emailRaw = "",
    ccRaw = "",
    countryRaw = "",
    timeZoneRaw = "",
    noteRaw = "",
  ] = columns;

  const internalName = collapseWhitespace(internalNameRaw);
  if (internalName === "") {
    return null;
  }

  const parsedNotes = parseClientNotes(noteRaw);
  const contacts: ClientSeedContact[] = [];
  const pocName = optionalName(pocRaw);
  const pocAddresses = parseAddressList(emailRaw);
  const pocEmail =
    pocAddresses[0]?.email ?? tryNormalizeClientEmail(emailRaw);

  if (pocName || pocEmail) {
    addContact(contacts, {
      name: pocName ?? pocAddresses[0]?.name ?? null,
      email: pocEmail,
      kind: "POC",
    });
  }

  for (const address of parseAddressList(ccRaw)) {
    addContact(contacts, {
      name: address.name,
      email: address.email,
      kind: "CC",
    });
  }

  for (const email of parsedNotes.internalEmails) {
    addContact(contacts, {
      name: null,
      email,
      kind: "INTERNAL",
    });
  }

  return {
    internalName: requireInternalName(internalName),
    companyName: normalizeOptionalClientText(companyNameRaw, 256),
    country: normalizeClientCountry(countryRaw),
    timeZone: normalizeClientTimeZone(timeZoneRaw),
    notes: parsedNotes.notes,
    houseAccount: parsedNotes.houseAccount,
    contacts,
  };
}

export function validateClientBatch(
  records: ClientSeedRecord[],
): ClientSeedRecord[] {
  const names = new Set<string>();
  for (const record of records) {
    const key = record.internalName.toLowerCase();
    if (names.has(key)) {
      throw new Error(`Duplicate internal name: ${record.internalName}`);
    }
    names.add(key);
  }
  return records;
}

export function parseClientsCsv(csv: string): ClientSeedRecord[] {
  const [header, ...rows] = parseCsvRows(csv);
  if (
    !header ||
    header.length < EXPECTED_HEADER.length ||
    EXPECTED_HEADER.some((value, index) => header[index] !== value)
  ) {
    throw new Error("Unexpected client seed CSV header");
  }

  const records: ClientSeedRecord[] = [];
  for (const row of rows) {
    const record = parseClientRow(row);
    if (record) {
      records.push(record);
    }
  }
  return validateClientBatch(records);
}

export async function importClientBatch(
  prisma: PrismaClient,
  records: ClientSeedRecord[],
): Promise<{ imported: number; skipped: number }> {
  const clients = validateClientBatch(records);
  let imported = 0;
  let skipped = 0;

  await prisma.$transaction(async (transaction) => {
    for (const client of clients) {
      const existing = await transaction.client.findUnique({
        where: { internalName: client.internalName },
        select: { id: true },
      });
      if (existing) {
        skipped += 1;
        continue;
      }
      await transaction.client.create({
        data: {
          internalName: client.internalName,
          companyName: client.companyName,
          country: client.country,
          timeZone: client.timeZone,
          notes: client.notes,
          houseAccount: client.houseAccount,
          contacts: {
            create: client.contacts.map((contact, index) => ({
              name: contact.name,
              email: contact.email,
              kind: contact.kind,
              sortOrder: index,
            })),
          },
        },
      });
      imported += 1;
    }
  });

  return { imported, skipped };
}

async function main(): Promise<void> {
  const seedPath = fileURLToPath(
    new URL("../data/seed/client-contacts.csv", import.meta.url),
  );
  const records = parseClientsCsv(await readFile(seedPath, "utf8"));
  const prisma = createPrismaClient();

  try {
    const result = await importClientBatch(prisma, records);
    console.info(
      `Imported ${result.imported} clients (${result.skipped} already present).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const entryPoint = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : undefined;

if (entryPoint === import.meta.url) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Client import failed: ${message}`);
    process.exitCode = 1;
  });
}
