import * as XLSX from "@e965/xlsx";

import { parseCsvRows, stripBom } from "./roster-csv";

export type RosterImportFile = {
  name: string;
  buffer: Buffer;
};

export type RosterImportBytes = {
  name: string;
  bytes: ArrayBuffer | Buffer;
};

export function readRosterSpreadsheetRowsFromBytes(
  file: RosterImportBytes,
): string[][] {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const workbook = XLSX.read(file.bytes, {
      type: file.bytes instanceof Buffer ? "buffer" : "array",
    });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return [];
    }
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      return [];
    }
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
      header: 1,
      defval: "",
    });
    return rows.map((row) => row.map((cell) => String(cell ?? "").trim()));
  }
  const text =
    file.bytes instanceof Buffer
      ? file.bytes.toString("utf-8")
      : new TextDecoder().decode(file.bytes);
  return parseCsvRows(stripBom(text));
}

export function readRosterSpreadsheetRows(file: RosterImportFile): string[][] {
  return readRosterSpreadsheetRowsFromBytes({
    name: file.name,
    bytes: file.buffer,
  });
}
