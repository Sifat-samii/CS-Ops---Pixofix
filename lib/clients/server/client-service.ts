import type { ClientContactKind, Prisma, PrismaClient } from "../../../generated/prisma/client";
import type { ClientTimeZoneSource } from "../domain/time-zones";
import {
  CLIENT_ERRORS,
  clientIsComplete,
  normalizeClientCountry,
  normalizeClientTimeZone,
  normalizeOptionalClientEmail,
  normalizeOptionalClientText,
  requireInternalName,
} from "../domain/normalize";

type Db = PrismaClient | Prisma.TransactionClient;

export type ClientContactInput = {
  name?: string | null;
  email?: string | null;
  kind: ClientContactKind;
};

export type ClientContactRecord = {
  id: string;
  name: string | null;
  email: string | null;
  kind: ClientContactKind;
  sortOrder: number;
};

export type ClientRecord = {
  id: string;
  internalName: string;
  companyName: string | null;
  country: string | null;
  timeZone: string | null;
  notes: string | null;
  houseAccount: boolean;
  complete: boolean;
  contacts: ClientContactRecord[];
  createdAt: Date;
  updatedAt: Date;
};

export type ClientListFilter = {
  search?: string;
  country?: string;
  completeness?: "all" | "complete" | "incomplete";
  houseAccount?: boolean;
};

export type CreateClientInput = {
  internalName: string;
  companyName?: string | null;
  country?: string | null;
  timeZone?: string | null;
  notes?: string | null;
  houseAccount?: boolean;
  contacts?: ClientContactInput[];
};

export type UpdateClientInput = CreateClientInput & { id: string };

const contactInclude = {
  contacts: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.ClientInclude;

function isPrismaUniqueViolation(
  error: unknown,
): error is { code: "P2002"; meta?: { target?: unknown } } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!isPrismaUniqueViolation(error)) {
    return false;
  }
  const target = error.meta?.target;
  return Array.isArray(target) && target.includes(field);
}

function contactEmails(
  contacts: Array<{ email: string | null }>,
): string[] {
  return contacts
    .map((contact) => contact.email)
    .filter((email): email is string => Boolean(email));
}

function assertUniqueContactEmailsInPayload(
  contacts: Array<{ email: string | null }>,
): void {
  const emails = contactEmails(contacts);
  if (new Set(emails).size !== emails.length) {
    throw new Error(CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL);
  }
}

async function assertContactEmailsAvailable(
  db: Db,
  contacts: Array<{ email: string | null; kind: ClientContactKind }>,
  excludeClientId?: string,
): Promise<void> {
  assertUniqueContactEmailsInPayload(contacts);
  for (const email of contactEmails(
    contacts.filter((contact) => contact.kind === "POC" || contact.kind === "CC"),
  )) {
    const existing = await db.clientContact.findFirst({
      where: {
        email: { equals: email, mode: "insensitive" },
        kind: { in: ["POC", "CC"] },
        ...(excludeClientId ? { clientId: { not: excludeClientId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL);
    }
  }
}

function normalizeContacts(
  contacts: ClientContactInput[] | undefined,
): Array<{
  name: string | null;
  email: string | null;
  kind: ClientContactKind;
  sortOrder: number;
}> {
  const normalized: Array<{
    name: string | null;
    email: string | null;
    kind: ClientContactKind;
    sortOrder: number;
  }> = [];

  for (const contact of contacts ?? []) {
    if (contact.kind !== "POC" && contact.kind !== "CC" && contact.kind !== "INTERNAL") {
      continue;
    }
    const name = normalizeOptionalClientText(
      contact.name,
      128,
      CLIENT_ERRORS.INVALID_CONTACT_NAME,
    );
    const email = normalizeOptionalClientEmail(contact.email);
    if (!name && !email) {
      continue;
    }
    normalized.push({
      name,
      email,
      kind: contact.kind,
      sortOrder: normalized.length,
    });
  }

  return normalized;
}

function toRecord(client: {
  id: string;
  internalName: string;
  companyName: string | null;
  country: string | null;
  timeZone: string | null;
  notes: string | null;
  houseAccount: boolean;
  createdAt: Date;
  updatedAt: Date;
  contacts: Array<{
    id: string;
    name: string | null;
    email: string | null;
    kind: ClientContactKind;
    sortOrder: number;
  }>;
}): ClientRecord {
  const contacts = client.contacts.map((contact) => ({
    id: contact.id,
    name: contact.name,
    email: contact.email,
    kind: contact.kind,
    sortOrder: contact.sortOrder,
  }));
  return {
    id: client.id,
    internalName: client.internalName,
    companyName: client.companyName,
    country: client.country,
    timeZone: client.timeZone,
    notes: client.notes,
    houseAccount: client.houseAccount,
    complete: clientIsComplete(contacts),
    contacts,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
  };
}

function accountFields(input: CreateClientInput) {
  return {
    internalName: requireInternalName(input.internalName),
    companyName: normalizeOptionalClientText(
      input.companyName,
      256,
      CLIENT_ERRORS.INVALID_COMPANY_NAME,
    ),
    country: normalizeClientCountry(input.country),
    timeZone: normalizeClientTimeZone(input.timeZone),
    notes: normalizeOptionalClientText(input.notes, 2000),
    houseAccount: Boolean(input.houseAccount),
  };
}

async function findDuplicateInternalName(
  db: Db,
  internalName: string,
  exceptId?: string,
) {
  return db.client.findFirst({
    where: {
      internalName: { equals: internalName, mode: "insensitive" },
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
}

export async function listClients(
  prisma: PrismaClient,
  filter: ClientListFilter = {},
): Promise<ClientRecord[]> {
  const search = filter.search?.trim() ?? "";
  const country = filter.country?.trim() ?? "";
  const clients = await prisma.client.findMany({
    where: {
      ...(country ? { country } : {}),
      ...(filter.houseAccount === undefined
        ? {}
        : { houseAccount: filter.houseAccount }),
      ...(search === ""
        ? {}
        : {
            OR: [
              { internalName: { contains: search, mode: "insensitive" } },
              { companyName: { contains: search, mode: "insensitive" } },
              { country: { contains: search, mode: "insensitive" } },
              { notes: { contains: search, mode: "insensitive" } },
              {
                contacts: {
                  some: {
                    OR: [
                      { name: { contains: search, mode: "insensitive" } },
                      { email: { contains: search, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }),
    },
    include: contactInclude,
    orderBy: [{ internalName: "asc" }],
  });

  const records = clients.map(toRecord);
  if (filter.completeness === "complete") {
    return records.filter((client) => client.complete);
  }
  if (filter.completeness === "incomplete") {
    return records.filter((client) => !client.complete);
  }
  return records;
}

export async function listClientTimeZones(
  prisma: PrismaClient,
): Promise<ClientTimeZoneSource[]> {
  return prisma.client.findMany({
    select: {
      id: true,
      internalName: true,
      country: true,
      timeZone: true,
    },
    orderBy: [{ internalName: "asc" }],
  });
}

export async function getClient(
  prisma: PrismaClient,
  id: string,
): Promise<ClientRecord> {
  const client = await prisma.client.findUnique({
    where: { id },
    include: contactInclude,
  });
  if (!client) {
    throw new Error(CLIENT_ERRORS.NOT_FOUND);
  }
  return toRecord(client);
}

export async function createClient(
  prisma: PrismaClient,
  input: CreateClientInput,
): Promise<ClientRecord> {
  const fields = accountFields(input);
  const contacts = normalizeContacts(input.contacts);

  try {
    const duplicate = await findDuplicateInternalName(prisma, fields.internalName);
    if (duplicate) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME);
    }
    await assertContactEmailsAvailable(prisma, contacts);
    const client = await prisma.client.create({
      data: {
        ...fields,
        contacts: { create: contacts },
      },
      include: contactInclude,
    });
    return toRecord(client);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME ||
        error.message === CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL)
    ) {
      throw error;
    }
    if (isUniqueViolation(error, "internalName")) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME);
    }
    if (isPrismaUniqueViolation(error)) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL);
    }
    throw error;
  }
}

export async function updateClient(
  prisma: PrismaClient,
  input: UpdateClientInput,
): Promise<ClientRecord> {
  const fields = accountFields(input);
  const contacts = normalizeContacts(input.contacts);

  try {
    return await prisma.$transaction(async (transaction) => {
      const current = await transaction.client.findUnique({
        where: { id: input.id },
        select: { id: true },
      });
      if (!current) {
        throw new Error(CLIENT_ERRORS.NOT_FOUND);
      }
      const duplicate = await findDuplicateInternalName(
        transaction,
        fields.internalName,
        input.id,
      );
      if (duplicate) {
        throw new Error(CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME);
      }
      await transaction.clientContact.deleteMany({
        where: { clientId: input.id },
      });
      await assertContactEmailsAvailable(transaction, contacts);
      return toRecord(
        await transaction.client.update({
          where: { id: input.id },
          data: {
            ...fields,
            contacts: { create: contacts },
          },
          include: contactInclude,
        }),
      );
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME ||
        error.message === CLIENT_ERRORS.NOT_FOUND ||
        error.message === CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL)
    ) {
      throw error;
    }
    if (isUniqueViolation(error, "internalName")) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_INTERNAL_NAME);
    }
    if (isPrismaUniqueViolation(error)) {
      throw new Error(CLIENT_ERRORS.DUPLICATE_CONTACT_EMAIL);
    }
    throw error;
  }
}

export function summarizeClients(clients: ClientRecord[]): {
  total: number;
  complete: number;
  incomplete: number;
  houseAccounts: number;
  countries: string[];
} {
  const countrySet = new Set<string>();
  let complete = 0;
  let houseAccounts = 0;
  for (const client of clients) {
    if (client.complete) {
      complete += 1;
    }
    if (client.houseAccount) {
      houseAccounts += 1;
    }
    if (client.country) {
      countrySet.add(client.country);
    }
  }
  return {
    total: clients.length,
    complete,
    incomplete: clients.length - complete,
    houseAccounts,
    countries: [...countrySet].sort((left, right) => left.localeCompare(right)),
  };
}
