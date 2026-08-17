import {
  LEAVE_ERRORS,
  type LeaveType,
} from "./errors";
import {
  LEAVE_BALANCE_TYPES,
  isLeaveBalanceType,
  type LeaveBalanceType,
} from "./display";

export const DEFAULT_LEAVE_LIMIT = 5;
export const MAX_LEAVE_LIMIT = 366;

export type LeaveBalanceBucket = {
  type: LeaveBalanceType;
  entitlement: number;
  used: number;
  remaining: number;
};

export function defaultLeaveEntitlements(): Record<LeaveBalanceType, number> {
  return {
    CASUAL: DEFAULT_LEAVE_LIMIT,
    SICK: DEFAULT_LEAVE_LIMIT,
    UNPAID: DEFAULT_LEAVE_LIMIT,
    EARLY: DEFAULT_LEAVE_LIMIT,
  };
}

export function entitlementsFromRows(
  rows: ReadonlyArray<{ leaveType: LeaveType; dayLimit: number }>,
): Record<LeaveBalanceType, number> {
  const limits = defaultLeaveEntitlements();
  for (const row of rows) {
    if (isLeaveBalanceType(row.leaveType)) {
      limits[row.leaveType] = row.dayLimit;
    }
  }
  return limits;
}

export function emptyLeaveUsage(): Record<LeaveBalanceType, number> {
  return { CASUAL: 0, SICK: 0, UNPAID: 0, EARLY: 0 };
}

export function addLeaveUsage(
  usage: Record<LeaveBalanceType, number>,
  leaveType: LeaveType,
  days: number,
): void {
  const counted = leaveType === "ANNUAL" ? "CASUAL" : leaveType;
  if (isLeaveBalanceType(counted)) {
    usage[counted] += days;
  }
}

export function toLeaveBalanceBuckets(
  usage: Record<LeaveBalanceType, number>,
  entitlements: Record<LeaveBalanceType, number> = defaultLeaveEntitlements(),
): LeaveBalanceBucket[] {
  return LEAVE_BALANCE_TYPES.map((type) => {
    const entitlement = entitlements[type];
    const used = usage[type];
    return {
      type,
      entitlement,
      used,
      remaining: Math.max(0, entitlement - used),
    };
  });
}

export function parseLeaveLimit(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(LEAVE_ERRORS.INVALID_LIMIT);
  }
  const dayLimit = Number(trimmed);
  if (dayLimit > MAX_LEAVE_LIMIT) {
    throw new Error(LEAVE_ERRORS.INVALID_LIMIT);
  }
  return dayLimit;
}

export function parseLeaveLimitForm(
  formData: FormData,
): Record<LeaveBalanceType, number> {
  const limits = defaultLeaveEntitlements();
  for (const type of LEAVE_BALANCE_TYPES) {
    limits[type] = parseLeaveLimit(String(formData.get(type) ?? ""));
  }
  return limits;
}

export function balanceBarTone(remaining: number, entitlement: number): "ok" | "warn" | "low" {
  if (entitlement <= 0) {
    return "low";
  }
  const ratio = remaining / entitlement;
  if (ratio > 0.3) {
    return "ok";
  }
  if (ratio > 0.1) {
    return "warn";
  }
  return "low";
}
