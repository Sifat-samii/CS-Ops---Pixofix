import {
  addUtcDays,
  calendarDateInTimeZone,
  parseDateKey,
} from "../../hr/calendar";

export type NextWeekRelation = "same_as_current" | "modified";

export type StandingPatternSlot = {
  weekday: number;
  userId: string;
  shiftId: string;
};

export type WeekAssignment = {
  userId: string;
  shiftId: string;
  workDate: Date | string;
};

function workDay(date: Date | string): Date {
  return typeof date === "string"
    ? parseDateKey(date)
    : calendarDateInTimeZone(date);
}

export function weekdayOfWorkDate(date: Date | string): number {
  return workDay(date).getUTCDay();
}

export function workDateForWeekday(weekStart: Date, weekday: number): Date {
  const offset = weekday === 0 ? 6 : weekday - 1;
  return addUtcDays(weekStart, offset);
}

function assignmentKey(slot: StandingPatternSlot): string {
  return `${slot.weekday}:${slot.userId}:${slot.shiftId}`;
}

function weekOrder(weekday: number): number {
  return weekday === 0 ? 7 : weekday;
}

export function patternFromSlots(
  slots: readonly WeekAssignment[],
): StandingPatternSlot[] {
  const byPersonDay = new Map<string, StandingPatternSlot>();
  for (const slot of slots) {
    const weekday = weekdayOfWorkDate(slot.workDate);
    byPersonDay.set(`${slot.userId}:${weekday}`, {
      weekday,
      userId: slot.userId,
      shiftId: slot.shiftId,
    });
  }
  return [...byPersonDay.values()].sort((left, right) => {
    const byWeekday = weekOrder(left.weekday) - weekOrder(right.weekday);
    if (byWeekday !== 0) {
      return byWeekday;
    }
    const byUser = left.userId.localeCompare(right.userId);
    if (byUser !== 0) {
      return byUser;
    }
    return left.shiftId.localeCompare(right.shiftId);
  });
}

export function compareWeekAssignments(
  current: readonly WeekAssignment[],
  next: readonly WeekAssignment[],
): NextWeekRelation {
  const currentKeys = new Set(patternFromSlots(current).map(assignmentKey));
  const nextKeys = new Set(patternFromSlots(next).map(assignmentKey));
  if (currentKeys.size !== nextKeys.size) {
    return "modified";
  }
  for (const key of currentKeys) {
    if (!nextKeys.has(key)) {
      return "modified";
    }
  }
  return "same_as_current";
}
