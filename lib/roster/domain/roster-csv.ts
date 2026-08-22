import { ROSTER_ERRORS } from "./errors";
import { isShiftEligibleRole } from "./eligibility";

export type RosterCsvPerson = {
  name: string;
  employeeId: string | null;
};

export type RosterCsvBlock = {
  label: string;
  startTime: string | null;
  endTime: string | null;
  people: RosterCsvPerson[];
};

export const ROSTER_WEEKDAY_KEYS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export type RosterWeekdayKey = (typeof ROSTER_WEEKDAY_KEYS)[number];

export type RosterGridRow = {
  name: string;
  employeeId: string | null;
  days: Partial<Record<RosterWeekdayKey, string>>;
};

export type ParsedRosterImport =
  | { format: "grid"; rows: RosterGridRow[] }
  | { format: "blocks"; blocks: RosterCsvBlock[] };

/** @deprecated Use `ParsedRosterImport` */
export type ParsedRosterCsv = ParsedRosterImport;

export type RosterCsvUnmatchedReason =
  | "unknown_person"
  | "unknown_shift"
  | "admin_not_rosterable"
  | "duplicate";

export type RosterCsvPlacement = {
  userId: string;
  shiftId: string;
  name: string;
  employeeId: string;
  weekday?: RosterWeekdayKey;
};

export type RosterCsvUnmatched = {
  name: string;
  employeeId: string | null;
  shiftLabel: string;
  reason: RosterCsvUnmatchedReason;
};

export type RosterCsvMatchResult = {
  placements: RosterCsvPlacement[];
  unmatched: RosterCsvUnmatched[];
};

type RosterCsvShift = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
};

type RosterCsvUser = {
  id: string;
  name: string;
  employeeId: string;
  role: "ADMIN" | "CS_EXECUTIVE";
};

const CLOCK_12H = /(\d{1,2}):(\d{2})\s*(AM|PM)/gi;

export function parseRosterImportRows(rows: string[][]): ParsedRosterImport {
  const gridHeaderIndex = findGridHeaderIndex(rows);
  if (gridHeaderIndex >= 0) {
    return {
      format: "grid",
      rows: parseGridRows(rows, gridHeaderIndex),
    };
  }
  return {
    format: "blocks",
    blocks: parseBlockRows(rows),
  };
}

export function parseRosterCsv(csv: string): ParsedRosterImport {
  return parseRosterImportRows(parseCsvRows(stripBom(csv)));
}

export function matchRosterCsv(input: {
  parsed: ParsedRosterImport;
  shifts: RosterCsvShift[];
  people: RosterCsvUser[];
}): RosterCsvMatchResult {
  if (input.parsed.format === "grid") {
    return matchGridRows(input.parsed.rows, input.shifts, input.people);
  }
  return matchBlockRows(input.parsed.blocks, input.shifts, input.people);
}

function matchGridRows(
  rows: RosterGridRow[],
  shifts: RosterCsvShift[],
  people: RosterCsvUser[],
): RosterCsvMatchResult {
  const placements: RosterCsvPlacement[] = [];
  const unmatched: RosterCsvUnmatched[] = [];
  const placedDayKeys = new Set<string>();
  const byEmployeeId = new Map(
    people.map((person) => [person.employeeId, person]),
  );
  const byName = buildNameIndex(people);

  for (const row of rows) {
    const user = resolveUser(row, byEmployeeId, byName);
    for (const weekday of ROSTER_WEEKDAY_KEYS) {
      const cell = (row.days[weekday] ?? "").trim();
      if (cell === "" || isOffCell(cell)) {
        continue;
      }
      if (!user) {
        unmatched.push({
          name: row.name,
          employeeId: row.employeeId,
          shiftLabel: `${weekday}: ${cell}`,
          reason: "unknown_person",
        });
        continue;
      }
      if (!isShiftEligibleRole(user.role)) {
        unmatched.push({
          name: row.name,
          employeeId: row.employeeId,
          shiftLabel: `${weekday}: ${cell}`,
          reason: "admin_not_rosterable",
        });
        continue;
      }
      const shift = matchShiftLabel(cell, shifts);
      if (!shift) {
        unmatched.push({
          name: row.name,
          employeeId: row.employeeId,
          shiftLabel: `${weekday}: ${cell}`,
          reason: "unknown_shift",
        });
        continue;
      }
      const dayKey = `${user.id}:${weekday}`;
      if (placedDayKeys.has(dayKey)) {
        unmatched.push({
          name: row.name,
          employeeId: row.employeeId,
          shiftLabel: `${weekday}: ${cell}`,
          reason: "duplicate",
        });
        continue;
      }
      placedDayKeys.add(dayKey);
      placements.push({
        userId: user.id,
        shiftId: shift.id,
        name: user.name,
        employeeId: user.employeeId,
        weekday,
      });
    }
  }

  return { placements, unmatched };
}

function matchBlockRows(
  blocks: RosterCsvBlock[],
  shifts: RosterCsvShift[],
  people: RosterCsvUser[],
): RosterCsvMatchResult {
  const placements: RosterCsvPlacement[] = [];
  const unmatched: RosterCsvUnmatched[] = [];
  const placedUserIds = new Set<string>();
  const byEmployeeId = new Map(
    people.map((person) => [person.employeeId, person]),
  );
  const byName = buildNameIndex(people);

  for (const block of blocks) {
    const shift = matchShift(block, shifts);
    for (const person of block.people) {
      if (!shift) {
        unmatched.push({
          name: person.name,
          employeeId: person.employeeId,
          shiftLabel: block.label,
          reason: "unknown_shift",
        });
        continue;
      }
      const user = resolveUser(person, byEmployeeId, byName);
      if (!user) {
        unmatched.push({
          name: person.name,
          employeeId: person.employeeId,
          shiftLabel: block.label,
          reason: "unknown_person",
        });
        continue;
      }
      if (!isShiftEligibleRole(user.role)) {
        unmatched.push({
          name: person.name,
          employeeId: person.employeeId,
          shiftLabel: block.label,
          reason: "admin_not_rosterable",
        });
        continue;
      }
      if (placedUserIds.has(user.id)) {
        unmatched.push({
          name: person.name,
          employeeId: person.employeeId,
          shiftLabel: block.label,
          reason: "duplicate",
        });
        continue;
      }
      placedUserIds.add(user.id);
      placements.push({
        userId: user.id,
        shiftId: shift.id,
        name: user.name,
        employeeId: user.employeeId,
      });
    }
  }
  return { placements, unmatched };
}

function parseGridRows(rows: string[][], headerIndex: number): RosterGridRow[] {
  const headerRow = rows[headerIndex] ?? [];
  const idCol = findColumnIndex(headerRow, /^id(\s*no\.?)?$/i);
  const nameCol = findColumnIndex(headerRow, /^name$/i);
  const weekdayCols = new Map<RosterWeekdayKey, number>();
  for (const weekday of ROSTER_WEEKDAY_KEYS) {
    const index = findColumnIndex(headerRow, new RegExp(`^${weekday}$`, "i"));
    if (index >= 0) {
      weekdayCols.set(weekday, index);
    }
  }
  if (idCol < 0 || nameCol < 0 || weekdayCols.size === 0) {
    throw new Error(ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS);
  }

  const gridRows: RosterGridRow[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    if (isIgnorableDataRow(row)) {
      continue;
    }
    const name = (row[nameCol] ?? "").trim();
    const idRaw = (row[idCol] ?? "").trim();
    if (name === "" && idRaw === "") {
      continue;
    }
    const days: Partial<Record<RosterWeekdayKey, string>> = {};
    for (const [weekday, columnIndex] of weekdayCols.entries()) {
      const value = (row[columnIndex] ?? "").trim();
      if (value !== "") {
        days[weekday] = value;
      }
    }
    if (Object.keys(days).length === 0 && name === "") {
      continue;
    }
    gridRows.push({
      name,
      employeeId: idRaw === "" ? null : idRaw,
      days,
    });
  }
  return gridRows;
}

function parseBlockRows(rows: string[][]): RosterCsvBlock[] {
  if (rows.length === 0) {
    throw new Error(ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS);
  }
  const headerIndex = rows.findIndex((row) =>
    row.some((cell) => isShiftHeaderCell(cell)),
  );
  if (headerIndex < 0) {
    throw new Error(ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS);
  }
  const headerRow = rows[headerIndex] ?? [];
  const starts: number[] = [];
  for (const [index, cell] of headerRow.entries()) {
    if (isShiftHeaderCell(cell)) {
      starts.push(index);
    }
  }
  if (starts.length === 0) {
    throw new Error(ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS);
  }
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const labelRow = rows[headerIndex + 1] ?? [];
  return starts.map((start, index) => {
    const end = starts[index + 1] ?? maxCols;
    const label = headerRow[start]?.trim() ?? "";
    const clocks = parseBlockClocks(label);
    const { nameCol, idCol } = resolveNameIdColumns(labelRow, start, end);
    const people: RosterCsvPerson[] = [];
    for (const row of rows.slice(headerIndex + 2)) {
      if (isIgnorableDataRow(row)) {
        continue;
      }
      const name = (row[nameCol] ?? "").trim();
      if (name === "") {
        continue;
      }
      const idRaw = idCol === null ? "" : (row[idCol] ?? "").trim();
      people.push({
        name,
        employeeId: idRaw === "" ? null : idRaw,
      });
    }
    return {
      label,
      startTime: clocks[0] ?? null,
      endTime: clocks[1] ?? null,
      people,
    };
  });
}

function findGridHeaderIndex(rows: string[][]): number {
  for (const [index, row] of rows.entries()) {
    const trimmed = row.map((cell) => cell.trim());
    const hasId = trimmed.some((cell) => /^id(\s*no\.?)?$/i.test(cell));
    const hasName = trimmed.some((cell) => /^name$/i.test(cell));
    const weekdayCount = ROSTER_WEEKDAY_KEYS.filter((weekday) =>
      trimmed.some((cell) => cell.toLowerCase() === weekday.toLowerCase()),
    ).length;
    if (hasId && hasName && weekdayCount >= 5) {
      return index;
    }
  }
  return -1;
}

function findColumnIndex(row: string[], pattern: RegExp): number {
  return row.findIndex((cell) => pattern.test(cell.trim()));
}

function buildNameIndex(people: RosterCsvUser[]): Map<string, RosterCsvUser[]> {
  const byName = new Map<string, RosterCsvUser[]>();
  for (const person of people) {
    const key = normalizeName(person.name);
    const bucket = byName.get(key) ?? [];
    bucket.push(person);
    byName.set(key, bucket);
  }
  return byName;
}

function resolveUser(
  person: RosterCsvPerson,
  byEmployeeId: Map<string, RosterCsvUser>,
  byName: Map<string, RosterCsvUser[]>,
): RosterCsvUser | null {
  if (person.employeeId) {
    return byEmployeeId.get(person.employeeId) ?? null;
  }
  const matches = byName.get(normalizeName(person.name)) ?? [];
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

function matchShiftLabel(
  label: string,
  shifts: RosterCsvShift[],
): RosterCsvShift | null {
  return matchShift(
    { label, startTime: null, endTime: null, people: [] },
    shifts,
  );
}

function matchShift(
  block: RosterCsvBlock,
  shifts: RosterCsvShift[],
): RosterCsvShift | null {
  const label = block.label.toLowerCase();
  const byName = [...shifts]
    .sort((left, right) => right.name.length - left.name.length)
    .find((shift) => label.includes(shift.name.toLowerCase()));
  if (byName) {
    return byName;
  }
  if (block.startTime && block.endTime) {
    const byWindow = shifts.find(
      (shift) =>
        shift.startTime === block.startTime && shift.endTime === block.endTime,
    );
    if (byWindow) {
      return byWindow;
    }
  }
  if (block.startTime) {
    return (
      shifts.find((shift) => shift.startTime === block.startTime) ?? null
    );
  }
  return null;
}

function resolveNameIdColumns(
  labelRow: string[],
  start: number,
  end: number,
): { nameCol: number; idCol: number | null } {
  let nameCol: number | null = null;
  let idCol: number | null = null;
  for (let index = start; index < end; index += 1) {
    const label = (labelRow[index] ?? "").trim();
    if (/^id(\s*no\.?)?$/i.test(label)) {
      idCol = index;
    } else if (/^name$/i.test(label)) {
      nameCol = index;
    }
  }
  return {
    nameCol: nameCol ?? start,
    idCol,
  };
}

function isOffCell(value: string): boolean {
  return /^off$/i.test(value.trim());
}

function isShiftHeaderCell(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") {
    return false;
  }
  if (/^(name|id(\s*no\.?)?)$/i.test(trimmed)) {
    return false;
  }
  if (/^week\s+\d+/i.test(trimmed)) {
    return false;
  }
  if (/\b(morning|evening|night)\b/i.test(trimmed)) {
    return true;
  }
  if (/\bshift\s*[-:]?\s*[a-z0-9]/i.test(trimmed)) {
    return true;
  }
  CLOCK_12H.lastIndex = 0;
  return CLOCK_12H.test(trimmed);
}

function parseBlockClocks(label: string): [string, string] | [] {
  CLOCK_12H.lastIndex = 0;
  const matches = [...label.matchAll(CLOCK_12H)];
  if (matches.length < 2) {
    return [];
  }
  const start = toTwentyFourHour(matches[0]);
  const end = toTwentyFourHour(matches[1]);
  return start && end ? [start, end] : [];
}

function toTwentyFourHour(match: RegExpMatchArray): string | null {
  const hourRaw = Number(match[1]);
  const minute = match[2];
  const suffix = match[3]?.toUpperCase();
  if (
    Number.isNaN(hourRaw) ||
    hourRaw < 1 ||
    hourRaw > 12 ||
    !minute ||
    (suffix !== "AM" && suffix !== "PM")
  ) {
    return null;
  }
  let hour = hourRaw % 12;
  if (suffix === "PM") {
    hour += 12;
  }
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

function isIgnorableDataRow(row: string[]): boolean {
  const cells = row.map((cell) => cell.trim()).filter((cell) => cell !== "");
  if (cells.length === 0) {
    return true;
  }
  if (cells.some((cell) => /^week\s+\d+/i.test(cell))) {
    return true;
  }
  if (cells.every((cell) => /^(name|id(\s*no\.?)?)$/i.test(cell))) {
    return true;
  }
  if (
    cells.length === 2 &&
    /^shift$/i.test(cells[0] ?? "") &&
    /^time$/i.test(cells[1] ?? "")
  ) {
    return true;
  }
  return false;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function stripBom(value: string): string {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

export function parseCsvRows(csv: string): string[][] {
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
    throw new Error(ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS);
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
