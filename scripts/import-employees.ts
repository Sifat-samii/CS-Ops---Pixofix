import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { z } from "zod";

import type { PrismaClient } from "../generated/prisma/client";
import { createPrismaClient } from "../lib/prisma";

const MONTHS = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
} as const;

export type EmployeeRole = "ADMIN" | "CS_EXECUTIVE";

export type EmployeeSeedRecord = {
  name: string;
  employeeId: string;
  designation: string;
  role: EmployeeRole;
  joiningDate: Date | null;
};

const employeeSeedSchema = z.object({
  name: z.string().trim().min(1),
  employeeId: z
    .string()
    .trim()
    .regex(/^\d+$/, "Employee ID must contain digits only"),
  designation: z.string().trim().min(1),
  role: z.enum(["ADMIN", "CS_EXECUTIVE"]),
  joiningDate: z.date().nullable(),
});

export function validateEmployeeBatch(
  records: EmployeeSeedRecord[],
): EmployeeSeedRecord[] {
  const validated = z.array(employeeSeedSchema).min(1).parse(records);
  const employeeIds = new Set<string>();

  for (const record of validated) {
    if (employeeIds.has(record.employeeId)) {
      throw new Error(`Duplicate employee ID: ${record.employeeId}`);
    }

    employeeIds.add(record.employeeId);
  }

  return validated;
}

export function parseJoiningDate(value: string): Date | null {
  const normalized = value.trim();

  if (normalized === "") {
    return null;
  }

  const match = /^(\d{1,2})-([A-Z][a-z]{2})-(\d{2})$/.exec(normalized);

  if (!match) {
    throw new Error(`Invalid joining date: ${value}`);
  }

  const [, dayText, monthText, yearText] = match;
  const month = MONTHS[monthText as keyof typeof MONTHS];
  const day = Number(dayText);
  const year = 2000 + Number(yearText);
  const date = new Date(Date.UTC(year, month, day));

  if (
    month === undefined ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid joining date: ${value}`);
  }

  return date;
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

  return rows;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function parseEmployeesCsv(csv: string): EmployeeSeedRecord[] {
  const [header, ...rows] = parseCsvRows(csv);
  const expectedHeader = [
    "name",
    "employeeId",
    "designation",
    "sourceRole",
    "joiningDate",
  ];

  if (
    !header ||
    header.length !== expectedHeader.length ||
    header.some((value, index) => value !== expectedHeader[index])
  ) {
    throw new Error("Unexpected employee seed CSV header");
  }

  return validateEmployeeBatch(
    rows.map(
      ([name, employeeId, designation, sourceRole, joiningDate], index) => {
      const normalizedRole = normalizeText(sourceRole);
      const role =
        normalizedRole === "Admin"
          ? "ADMIN"
          : normalizedRole === "Executive"
            ? "CS_EXECUTIVE"
            : null;

      if (!role) {
        throw new Error(`Invalid role on CSV row ${index + 2}`);
      }

        return {
          name: normalizeText(name),
          employeeId: normalizeText(employeeId),
          designation: normalizeText(designation),
          role,
          joiningDate: parseJoiningDate(joiningDate),
        };
      },
    ),
  );
}

export async function importEmployeeBatch(
  prisma: PrismaClient,
  records: EmployeeSeedRecord[],
): Promise<number> {
  const employees = validateEmployeeBatch(records);

  await prisma.$transaction(async (transaction) => {
    for (const employee of employees) {
      const joiningDateUpdate =
        employee.joiningDate === null
          ? {}
          : { joiningDate: employee.joiningDate };

      await transaction.user.upsert({
        where: { employeeId: employee.employeeId },
        create: {
          employeeId: employee.employeeId,
          name: employee.name,
          designation: employee.designation,
          role: employee.role,
          joiningDate: employee.joiningDate,
        },
        update: {
          name: employee.name,
          designation: employee.designation,
          role: employee.role,
          ...joiningDateUpdate,
        },
      });
    }
  });

  return employees.length;
}

async function main(): Promise<void> {
  const seedPath = fileURLToPath(
    new URL("../data/seed/employees.csv", import.meta.url),
  );
  const employees = parseEmployeesCsv(await readFile(seedPath, "utf8"));
  const prisma = createPrismaClient();

  try {
    const importedCount = await importEmployeeBatch(prisma, employees);
    console.info(`Imported ${importedCount} employees.`);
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
    console.error(`Employee import failed: ${message}`);
    process.exitCode = 1;
  });
}
