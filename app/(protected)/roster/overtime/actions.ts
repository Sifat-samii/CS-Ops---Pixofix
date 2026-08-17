"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { isOvertimeReviewDecision } from "../../../../lib/overtime/domain/errors";
import {
  assignOvertime,
  reviewOvertime,
} from "../../../../lib/overtime/server/overtime-service";

export type OvertimeActionState = {
  error?: string;
};

function fail(error: unknown): OvertimeActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

function revalidateOvertime(): void {
  revalidatePath("/roster/overtime");
  revalidatePath("/roster/current");
}

export async function assignOvertimeAction(
  _previous: OvertimeActionState,
  formData: FormData,
): Promise<OvertimeActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await assignOvertime(getPrismaClient(), {
      actorId: actor.id,
      userId: String(formData.get("userId") ?? ""),
      workDate: String(formData.get("workDate") ?? ""),
      shiftId: String(formData.get("shiftId") ?? ""),
      extraHours: Number(formData.get("extraHours") ?? ""),
      note: String(formData.get("note") ?? ""),
    });
    revalidateOvertime();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function reviewOvertimeAction(
  _previous: OvertimeActionState,
  formData: FormData,
): Promise<OvertimeActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const decision = String(formData.get("decision") ?? "");
    if (!isOvertimeReviewDecision(decision)) {
      return fail(new Error("Choose approve or reject."));
    }
    await reviewOvertime(getPrismaClient(), {
      actorId: actor.id,
      entryId: String(formData.get("entryId") ?? ""),
      decision,
      reviewNote: String(formData.get("reviewNote") ?? ""),
    });
    revalidateOvertime();
    return {};
  } catch (error) {
    return fail(error);
  }
}
