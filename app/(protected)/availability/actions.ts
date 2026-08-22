"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "../../../lib/auth/guards";
import type { AvailabilityStatus } from "../../../lib/availability/domain/status";
import { setAvailability } from "../../../lib/availability/server/availability-service";
import { getPrismaClient } from "../../../lib/prisma";

export type AvailabilityActionState = {
  error?: string;
};

const STATUSES = new Set<AvailabilityStatus>(["ONLINE", "BUSY", "ON_BREAK"]);

function fail(error: unknown): AvailabilityActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

export async function setAvailabilityAction(
  _previous: AvailabilityActionState,
  formData: FormData,
): Promise<AvailabilityActionState> {
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    const status = String(formData.get("status") ?? "") as AvailabilityStatus;
    if (!STATUSES.has(status)) {
      return { error: "Choose Online, Busy, or On Break." };
    }
    await setAvailability(getPrismaClient(), {
      actorId: actor.id,
      status,
    });
    revalidatePath("/", "layout");
    revalidatePath("/workspace/assignment");
    revalidatePath("/attendance");
    revalidatePath("/roster/current");
    return {};
  } catch (error) {
    return fail(error);
  }
}
