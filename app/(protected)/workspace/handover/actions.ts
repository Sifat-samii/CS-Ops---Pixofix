"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../../lib/actions/errors";

import { requireUser } from "../../../../lib/auth/guards";
import {
  acceptHandover,
  cancelHandover,
  createHandover,
  declineHandover,
} from "../../../../lib/handover/server/handover-service";
import { getPrismaClient } from "../../../../lib/prisma";

export type HandoverActionState = {
  error?: string;
  success?: string;
};

function fail(error: unknown): HandoverActionState {
  return {
    error: actionErrorMessage(
      error,
      "The handover request could not be completed.",
    ),
  };
}

function refreshHandover(): void {
  revalidatePath("/", "layout");
  revalidatePath("/workspace/handover");
  revalidatePath("/workspace/assignment");
  revalidatePath("/workspace/support-desk");
}

function structuredSummary(formData: FormData): string {
  const sections = [
    ["Completed this shift", "completed"],
    ["Still needs action", "needsAction"],
    ["Urgent / at risk", "atRisk"],
    ["Client commitments", "commitments"],
  ] as const;
  return sections
    .map(([label, field]) => [label, String(formData.get(field) ?? "").trim()] as const)
    .filter(([, value]) => value.length > 0)
    .map(([label, value]) => `${label}:\n${value}`)
    .join("\n\n");
}

export async function createHandoverAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const actor = await requireUser();
  try {
    await createHandover(getPrismaClient(), {
      actor,
      toUserId: String(formData.get("toUserId") ?? ""),
      ticketIds: formData.getAll("ticketIds").map(String),
      summary: structuredSummary(formData),
    });
    refreshHandover();
    return { success: "Handover sent. Tickets stay with you until it is accepted." };
  } catch (error) {
    return fail(error);
  }
}

export async function acceptHandoverAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const actor = await requireUser();
  try {
    await acceptHandover(getPrismaClient(), {
      actor,
      handoverId: String(formData.get("handoverId") ?? ""),
    });
    refreshHandover();
    return { success: "Handover accepted. The tickets are now assigned to you." };
  } catch (error) {
    return fail(error);
  }
}

export async function declineHandoverAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const actor = await requireUser();
  try {
    await declineHandover(getPrismaClient(), {
      actor,
      handoverId: String(formData.get("handoverId") ?? ""),
      reason: String(formData.get("reason") ?? ""),
    });
    refreshHandover();
    return { success: "Handover declined. The tickets remain with the sender." };
  } catch (error) {
    return fail(error);
  }
}

export async function cancelHandoverAction(
  _previous: HandoverActionState,
  formData: FormData,
): Promise<HandoverActionState> {
  const actor = await requireUser();
  try {
    await cancelHandover(getPrismaClient(), {
      actor,
      handoverId: String(formData.get("handoverId") ?? ""),
    });
    refreshHandover();
    return {
      success:
        actor.role === "ADMIN"
          ? "Handover cancelled. Use Assignment if ticket ownership must change."
          : "Handover cancelled. The tickets remain assigned to you.",
    };
  } catch (error) {
    return fail(error);
  }
}
