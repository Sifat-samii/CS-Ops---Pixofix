"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { clockIn, signOff } from "../../../lib/attendance/server/attendance-service";

export type AttendanceClockState = {
  error?: string;
};

function fail(error: unknown): AttendanceClockState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

function revalidateClock(): void {
  revalidatePath("/", "layout");
  revalidatePath("/attendance");
  revalidatePath("/attendance/history");
  revalidatePath("/roster/current");
  revalidatePath("/workspace/assignment");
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
