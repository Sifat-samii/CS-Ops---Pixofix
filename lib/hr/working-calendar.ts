import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import {
  dateKey,
  eachDayInclusive,
  isWeeklyHolidayDate,
  parseDateKey,
  storedDateKey,
} from "./calendar";

type Db = PrismaClient | Prisma.TransactionClient;

export type CompanyHolidayEntry = {
  date: string;
  name: string;
};

export type WorkingCalendar = {
  companyHolidays: readonly CompanyHolidayEntry[];
  companyHolidayDates: ReadonlySet<string>;
  weeklyHolidayWorkingDates: ReadonlySet<string>;
  isClosed: (date: Date | string) => boolean;
  companyHolidayName: (date: Date | string) => string | null;
  closedDateKeys: (start: Date, end: Date) => string[];
  workDateKeys: (start: Date, end: Date) => string[];
};

type WorkingCalendarStore = {
  companyHoliday: {
    findMany: (args: {
      where?: { date: { gte: Date; lte: Date } };
      select: { date: true; name: true };
      orderBy?: { date: "asc" };
    }) => Promise<Array<{ date: Date; name: string }>>;
  };
  weeklyHolidayWorkingDay: {
    findMany: (args: {
      where?: { date: { gte: Date; lte: Date } };
      select: { date: true };
      orderBy?: { date: "asc" };
    }) => Promise<Array<{ date: Date }>>;
  };
};

function toDateKey(date: Date | string): string {
  return typeof date === "string" ? date : storedDateKey(date);
}

function toDate(date: Date | string): Date {
  return typeof date === "string" ? parseDateKey(date) : date;
}

export function createWorkingCalendar(input: {
  companyHolidays?: readonly CompanyHolidayEntry[];
  companyHolidayDates?: Iterable<string>;
  weeklyHolidayWorkingDates?: Iterable<string>;
} = {}): WorkingCalendar {
  const companyHolidays = input.companyHolidays ?? [];
  const companyHolidayDates = new Set([
    ...companyHolidays.map((holiday) => holiday.date),
    ...(input.companyHolidayDates ?? []),
  ]);
  const weeklyHolidayWorkingDates = new Set(
    input.weeklyHolidayWorkingDates ?? [],
  );

  function isClosed(date: Date | string): boolean {
    const key = toDateKey(date);
    return (
      companyHolidayDates.has(key) ||
      isWeeklyHolidayDate(toDate(date), weeklyHolidayWorkingDates)
    );
  }

  function companyHolidayName(date: Date | string): string | null {
    const key = toDateKey(date);
    return (
      companyHolidays.find((holiday) => holiday.date === key)?.name ?? null
    );
  }

  function closedDateKeys(start: Date, end: Date): string[] {
    return eachDayInclusive(start, end)
      .filter((day) => isClosed(day))
      .map(dateKey);
  }

  function workDateKeys(start: Date, end: Date): string[] {
    return eachDayInclusive(start, end)
      .filter((day) => !isClosed(day))
      .map(dateKey);
  }

  return {
    companyHolidays,
    companyHolidayDates,
    weeklyHolidayWorkingDates,
    isClosed,
    companyHolidayName,
    closedDateKeys,
    workDateKeys,
  };
}

export async function loadWorkingCalendar(
  db: WorkingCalendarStore | Db,
  start?: Date,
  end?: Date,
): Promise<WorkingCalendar> {
  const where =
    start !== undefined && end !== undefined
      ? { date: { gte: start, lte: end } }
      : undefined;
  const [companyRows, workingRows] = await Promise.all([
    db.companyHoliday.findMany({
      where,
      select: { date: true, name: true },
      orderBy: { date: "asc" },
    }),
    db.weeklyHolidayWorkingDay.findMany({
      where,
      select: { date: true },
      orderBy: { date: "asc" },
    }),
  ]);
  return createWorkingCalendar({
    companyHolidays: companyRows.map((row) => ({
      date: storedDateKey(row.date),
      name: row.name,
    })),
    weeklyHolidayWorkingDates: workingRows.map((row) => storedDateKey(row.date)),
  });
}
