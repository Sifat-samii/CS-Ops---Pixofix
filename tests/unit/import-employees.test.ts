import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  parseEmployeesCsv,
  parseJoiningDate,
  validateEmployeeBatch,
} from "../../scripts/import-employees";

describe("employee CSV import", () => {
  it("parses joining dates deterministically in UTC", () => {
    expect(parseJoiningDate("18-Apr-25")).toEqual(
      new Date("2025-04-18T00:00:00.000Z"),
    );
    expect(parseJoiningDate("")).toBeNull();
  });

  it("parses the canonical 15-person seed roster", async () => {
    const csv = await readFile(
      new URL("../../data/seed/employees.csv", import.meta.url),
      "utf8",
    );

    const employees = parseEmployeesCsv(csv);

    expect(employees).toHaveLength(15);
    expect(employees.filter(({ role }) => role === "ADMIN")).toHaveLength(2);
    expect(
      employees.filter(({ role }) => role === "CS_EXECUTIVE"),
    ).toHaveLength(13);
    expect(
      employees.filter(({ joiningDate }) => joiningDate === null),
    ).toHaveLength(6);
    expect(
      employees.filter(
        ({ joiningDate, role }) =>
          role === "CS_EXECUTIVE" && joiningDate === null,
      ),
    ).toHaveLength(4);
    expect(
      employees.filter(
        ({ joiningDate, role }) => role === "ADMIN" && joiningDate === null,
      ),
    ).toHaveLength(2);
    expect(employees.find(({ employeeId }) => employeeId === "1371")?.name).toBe(
      "SK Afif Hossain",
    );
  });

  it("rejects duplicate employee IDs", () => {
    expect(() =>
      validateEmployeeBatch([
        {
          name: "First User",
          employeeId: "1001",
          designation: "Executive",
          role: "CS_EXECUTIVE",
          joiningDate: null,
        },
        {
          name: "Second User",
          employeeId: "1001",
          designation: "Executive",
          role: "CS_EXECUTIVE",
          joiningDate: null,
        },
      ]),
    ).toThrow(/duplicate employee id/i);
  });

  it("rejects invalid employee IDs", () => {
    expect(() =>
      validateEmployeeBatch([
        {
          name: "Invalid User",
          employeeId: "not-an-id",
          designation: "Executive",
          role: "CS_EXECUTIVE",
          joiningDate: null,
        },
      ]),
    ).toThrow(/employee id/i);
  });
});
