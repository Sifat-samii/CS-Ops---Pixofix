"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import {
  assignRosterSlot,
  createNextWeekDraft,
  createShift,
  importNextWeekRoster,
  publishRosterWeek,
  removeShift,
  setWeeklyHolidayEnabled,
  startCurrentWeek,
  unassignRosterSlot,
  type RosterCsvImportReport,
} from "../../../lib/roster/server/roster-service";

export type RosterActionState = {
  error?: string;
  ok?: boolean;
  report?: RosterCsvImportReport;
};

function fail(error: unknown): RosterActionState {
  return {
    error: actionErrorMessage(error),
  };
}

function revalidateRoster(): void {
  revalidatePath("/roster/current");
  revalidatePath("/roster/history");
  revalidatePath("/attendance");
}

export async function startCurrentWeekAction(): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await startCurrentWeek(getPrismaClient(), { actorId: actor.id });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function createNextWeekDraftAction(): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await createNextWeekDraft(getPrismaClient(), { actorId: actor.id });
    revalidateRoster();
  } catch (error) {
    return fail(error);
  }
  redirect("/roster/current?view=next");
}

export async function publishRosterWeekAction(
  _previous: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await publishRosterWeek(getPrismaClient(), {
      actorId: actor.id,
      weekId: String(formData.get("weekId") ?? ""),
    });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function createShiftAction(
  _previous: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await createShift(getPrismaClient(), {
      actorId: actor.id,
      name: String(formData.get("name") ?? ""),
      startTime: String(formData.get("startTime") ?? ""),
      endTime: String(formData.get("endTime") ?? ""),
    });
    revalidateRoster();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function removeShiftAction(
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await removeShift(getPrismaClient(), {
      actorId: actor.id,
      shiftId: String(formData.get("shiftId") ?? ""),
    });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function assignRosterSlotAction(
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await assignRosterSlot(getPrismaClient(), {
      actorId: actor.id,
      weekId: String(formData.get("weekId") ?? ""),
      userId: String(formData.get("userId") ?? ""),
      shiftId: String(formData.get("shiftId") ?? ""),
      workDate: String(formData.get("workDate") ?? ""),
      acknowledgeLeaveConflict:
        String(formData.get("acknowledgeLeaveConflict") ?? "") === "1",
    });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function unassignRosterSlotAction(
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await unassignRosterSlot(getPrismaClient(), {
      actorId: actor.id,
      weekId: String(formData.get("weekId") ?? ""),
      userId: String(formData.get("userId") ?? ""),
      workDate: String(formData.get("workDate") ?? ""),
    });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function importNextWeekRosterAction(
  _previous: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const file = formData.get("csv");
    if (!(file instanceof File) || file.size === 0) {
      throw new Error("Choose a roster file.");
    }
    const report = await importNextWeekRoster(getPrismaClient(), {
      actorId: actor.id,
      file: {
        name: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
      },
    });
    revalidateRoster();
    return { ok: true, report };
  } catch (error) {
    return fail(error);
  }
}

export async function setWeeklyHolidayEnabledAction(
  formData: FormData,
): Promise<RosterActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await setWeeklyHolidayEnabled(getPrismaClient(), {
      actorId: actor.id,
      date: String(formData.get("date") ?? ""),
      enabled: String(formData.get("enabled") ?? "") === "1",
    });
    revalidateRoster();
    return {};
  } catch (error) {
    return fail(error);
  }
}
