"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { clockIn, signOff } from "../../../lib/attendance/server/attendance-service";
import { startOvertime } from "../../../lib/attendance/server/shift-boundary-service";

export type AttendanceClockState = {
  error?: string;
};

function fail(error: unknown): AttendanceClockState {
  return {
    error: actionErrorMessage(error),
  };
}

function revalidateClock(): void {
  revalidatePath("/", "layout");
  revalidatePath("/attendance");
  revalidatePath("/attendance/history");
  revalidatePath("/roster/current");
  revalidatePath("/workspace/assignment");
  revalidatePath("/workspace/support-desk");
  revalidatePath("/workspace/handover");
  revalidatePath("/roster/overtime");
}

export async function clockInAction(
  previous: AttendanceClockState,
): Promise<AttendanceClockState> {
  void previous;
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    await clockIn(getPrismaClient(), { actorId: actor.id });
    revalidateClock();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function signOffAction(
  previous: AttendanceClockState,
): Promise<AttendanceClockState> {
  void previous;
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    await signOff(getPrismaClient(), { actorId: actor.id });
    revalidateClock();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function startOvertimeAction(
  previous: AttendanceClockState,
): Promise<AttendanceClockState> {
  void previous;
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    await startOvertime(getPrismaClient(), { actorId: actor.id });
    revalidateClock();
    return {};
  } catch (error) {
    return fail(error);
  }
}
