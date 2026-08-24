import { shiftWindow } from "../../attendance/domain/clock";
import type { AvailabilityStatus } from "../../availability/domain/status";

export type PresenceIndicator = AvailabilityStatus | "ABSENT" | "IDLE";

export const PRESENCE_LABELS: Record<PresenceIndicator, string> = {
  ONLINE: "Online",
  BUSY: "Busy",
  ON_BREAK: "On Break",
  ABSENT: "Absent",
  IDLE: "Idle",
};

export const PRESENCE_TONE: Record<PresenceIndicator, string> = {
  ONLINE: "bg-success",
  BUSY: "bg-warning",
  ON_BREAK: "bg-muted",
  ABSENT: "bg-danger",
  IDLE: "bg-accent",
};

export function resolvePresenceIndicator(input: {
  openAvailability: AvailabilityStatus | null;
  assignedShiftRunning: boolean;
  onApprovedLeave: boolean;
  signedOff: boolean;
  clockedIn?: boolean;
  hasActiveSession?: boolean;
}): PresenceIndicator | null {
  // An executive may use general areas while off shift, but remains unavailable
  // for attendance and support work. Keep that distinct from working presence.
  if (!input.assignedShiftRunning && input.hasActiveSession) {
    return "IDLE";
  }
  if (input.openAvailability) {
    return input.openAvailability;
  }
  if (input.clockedIn) {
    return "ONLINE";
  }
  if (input.onApprovedLeave || input.signedOff) {
    return null;
  }
  if (input.assignedShiftRunning) {
    return "ABSENT";
  }
  return null;
}

export function resolveAdminPresenceIndicator(
  hasActiveSession: boolean,
): PresenceIndicator | null {
  return hasActiveSession ? "ONLINE" : null;
}

export function rosterChipShowsLivePresence(input: {
  view: "current" | "next";
  workDate?: Date;
  startTime?: string;
  endTime?: string;
  now: Date;
}): boolean {
  if (input.view !== "current") {
    return false;
  }
  if (!input.workDate || !input.startTime || !input.endTime) {
    return true;
  }
  return assignedShiftCoversNow(
    [
      {
        workDate: input.workDate,
        startTime: input.startTime,
        endTime: input.endTime,
      },
    ],
    input.now,
  );
}

export function assignedShiftCoversNow(
  slots: Array<{
    workDate: Date;
    startTime: string;
    endTime: string;
    closed?: boolean;
  }>,
  now: Date,
): boolean {
  return slots.some((slot) => {
    if (slot.closed) {
      return false;
    }
    const window = shiftWindow(slot.workDate, slot.startTime, slot.endTime);
    return (
      now.getTime() >= window.start.getTime() &&
      now.getTime() < window.end.getTime()
    );
  });
}
