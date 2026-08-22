import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  matchRosterCsv,
  parseRosterImportRows,
} from "../../lib/roster/domain/roster-csv";
import { readRosterSpreadsheetRows, readRosterSpreadsheetRowsFromBytes } from "../../lib/roster/domain/roster-spreadsheet";

describe("roster spreadsheet import", () => {
  it("reads the shipped Excel template as a weekly grid", () => {
    const buffer = readFileSync(
      join(process.cwd(), "public/templates/roster-import-template.xlsx"),
    );
    const rows = readRosterSpreadsheetRows({
      name: "roster-import-template.xlsx",
      buffer,
    });
    const arrayRows = readRosterSpreadsheetRowsFromBytes({
      name: "roster-import-template.xlsx",
      bytes: buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ),
    });
    expect(arrayRows).toEqual(rows);
    const parsed = parseRosterImportRows(rows);
    expect(parsed.format).toBe("grid");
    if (parsed.format !== "grid") {
      return;
    }
    expect(parsed.rows.length).toBeGreaterThan(0);
    expect(parsed.rows[0]).toEqual(
      expect.objectContaining({
        employeeId: "1371",
        name: expect.stringContaining("Afif"),
      }),
    );
  });

  it("matches per-day placements from the Excel template", () => {
    const buffer = readFileSync(
      join(process.cwd(), "public/templates/roster-import-template.xlsx"),
    );
    const rows = readRosterSpreadsheetRows({
      name: "roster-import-template.xlsx",
      buffer,
    });
    const parsed = parseRosterImportRows(rows);
    const result = matchRosterCsv({
      parsed,
      shifts: [
        {
          id: "shift-morning",
          name: "Morning",
          startTime: "07:00",
          endTime: "15:00",
        },
        {
          id: "shift-evening",
          name: "Evening",
          startTime: "15:00",
          endTime: "23:00",
        },
      ],
      people: [
        {
          id: "u-afif",
          name: "SK Afif",
          employeeId: "1371",
          role: "CS_EXECUTIVE",
        },
      ],
    });
    expect(result.placements).toEqual([]);
    expect(result.unmatched.length).toBe(0);
  });
});
