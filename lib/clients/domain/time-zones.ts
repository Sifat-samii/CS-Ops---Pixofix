import { ROSTER_TIME_ZONE } from "../../hr/calendar";
import { ianaTimeZone } from "./normalize";

export const OFFICE_TIME_ZONE = ROSTER_TIME_ZONE;
export const UNMAPPED_TIME_ZONE_KEY = "unmapped";

const OPEN_START_MINUTES = 9 * 60;
const OPEN_END_MINUTES = 17 * 60;
const DAY_START_MINUTES = 6 * 60;
const DAY_END_MINUTES = 18 * 60;
const WEEKEND_DAYS = new Set(["Saturday", "Sunday"]);

export type ClientTimeZoneSource = {
  id: string;
  internalName: string;
  country: string | null;
  timeZone: string | null;
};

export type ClientTimeZoneMember = {
  id: string;
  internalName: string;
};

export type ClientTimeZoneDayPeriod = "day" | "night";

export type ClientTimeZoneStatus = "open" | "sleeping" | "unknown";

export type ClientTimeZoneGroup = {
  key: string;
  iana: string | null;
  label: string;
  country: string | null;
  abbreviation: string | null;
  localTime: string | null;
  bangladeshTime: string | null;
  dayPeriod: ClientTimeZoneDayPeriod | null;
  status: ClientTimeZoneStatus;
  clients: ClientTimeZoneMember[];
};

export type ClientTimeZoneBoard = {
  bangladeshTime: string;
  bangladeshDayPeriod: ClientTimeZoneDayPeriod;
  groups: ClientTimeZoneGroup[];
};

type MutableGroup = Omit<ClientTimeZoneGroup, "clients"> & {
  clients: ClientTimeZoneMember[];
  utcOffsetMinutes: number;
};

export function buildClientTimeZoneBoard(
  clients: readonly ClientTimeZoneSource[],
  now = new Date(),
): ClientTimeZoneBoard {
  const bangladeshTime = formatClock(now, OFFICE_TIME_ZONE);
  const bangladeshDayPeriod = dayPeriodFor(now, OFFICE_TIME_ZONE);
  const grouped = new Map<string, MutableGroup>();

  for (const client of clients) {
    const iana = ianaTimeZone(client.timeZone, client.country);
    const key = iana ?? UNMAPPED_TIME_ZONE_KEY;
    const existing = grouped.get(key);
    const member = { id: client.id, internalName: client.internalName };

    if (existing) {
      existing.clients.push(member);
      existing.country = sharedCountry(existing.country, client.country);
      continue;
    }

    if (!iana) {
      grouped.set(key, {
        key,
        iana: null,
        label: "Timezone not set",
        country: null,
        abbreviation: null,
        localTime: null,
        bangladeshTime: null,
        dayPeriod: null,
        status: "unknown",
        utcOffsetMinutes: Number.NEGATIVE_INFINITY,
        clients: [member],
      });
      continue;
    }

    grouped.set(key, {
      key,
      iana,
      label: cityLabel(iana),
      country: client.country,
      abbreviation: currentAbbreviation(now, iana),
      localTime: formatClock(now, iana),
      bangladeshTime,
      dayPeriod: dayPeriodFor(now, iana),
      status: zoneStatus(now, iana),
      utcOffsetMinutes: utcOffsetMinutes(now, iana),
      clients: [member],
    });
  }

  const groups = [...grouped.values()]
    .map((group) => ({
      ...group,
      clients: [...group.clients].sort((left, right) =>
        left.internalName.localeCompare(right.internalName),
      ),
    }))
    .sort(compareGroups)
    .map((group) => ({
      key: group.key,
      iana: group.iana,
      label: group.label,
      country: group.country,
      abbreviation: group.abbreviation,
      localTime: group.localTime,
      bangladeshTime: group.bangladeshTime,
      dayPeriod: group.dayPeriod,
      status: group.status,
      clients: group.clients,
    }));

  return { bangladeshTime, bangladeshDayPeriod, groups };
}

function compareGroups(left: MutableGroup, right: MutableGroup): number {
  const statusDelta = statusRank(left.status) - statusRank(right.status);
  if (statusDelta !== 0) {
    return statusDelta;
  }
  const offsetDelta = right.utcOffsetMinutes - left.utcOffsetMinutes;
  if (offsetDelta !== 0) {
    return offsetDelta;
  }
  return left.label.localeCompare(right.label);
}

function statusRank(status: ClientTimeZoneStatus): number {
  if (status === "open") {
    return 0;
  }
  if (status === "sleeping") {
    return 1;
  }
  return 2;
}

function sharedCountry(
  current: string | null,
  next: string | null,
): string | null {
  if (current === null) {
    return null;
  }
  return current === next ? current : null;
}

function cityLabel(iana: string): string {
  const city = iana.split("/").at(-1) ?? iana;
  return city.replaceAll("_", " ");
}

export function clientOfficeStatus(
  now: Date,
  iana: string,
): ClientTimeZoneStatus {
  return zoneStatus(now, iana);
}

export function isClientOfficeClosing(now: Date, iana: string): boolean {
  if (clientOfficeStatus(now, iana) !== "open") {
    return false;
  }
  const parts = localParts(now, iana);
  const minutes = parts.hour * 60 + parts.minute;
  return minutes >= OPEN_END_MINUTES - 2 * 60 && minutes < OPEN_END_MINUTES;
}

function zoneStatus(now: Date, iana: string): ClientTimeZoneStatus {
  const parts = localParts(now, iana);
  if (WEEKEND_DAYS.has(parts.weekday)) {
    return "sleeping";
  }
  const minutes = parts.hour * 60 + parts.minute;
  if (minutes >= OPEN_START_MINUTES && minutes < OPEN_END_MINUTES) {
    return "open";
  }
  return "sleeping";
}

function formatClock(now: Date, timeZone: string): string {
  const parts = localParts(now, timeZone);
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const meridiem = parts.hour < 12 ? "AM" : "PM";
  return `${hour12}:${pad(parts.minute)}:${pad(parts.second)} ${meridiem}`;
}

function dayPeriodFor(now: Date, timeZone: string): ClientTimeZoneDayPeriod {
  const parts = localParts(now, timeZone);
  const minutes = parts.hour * 60 + parts.minute;
  if (minutes >= DAY_START_MINUTES && minutes < DAY_END_MINUTES) {
    return "day";
  }
  return "night";
}

function currentAbbreviation(now: Date, timeZone: string): string | null {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short",
    hour: "2-digit",
  }).formatToParts(now);
  const name = formatted.find((part) => part.type === "timeZoneName")?.value;
  return name && name !== timeZone ? name : null;
}

function utcOffsetMinutes(now: Date, timeZone: string): number {
  const parts = localParts(now, timeZone);
  const asLocal = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return (asLocal - now.getTime()) / 60_000;
}

function localParts(now: Date, timeZone: string): {
  weekday: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    formatted.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: value("weekday"),
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")),
    minute: Number(value("minute")),
    second: Number(value("second")),
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
