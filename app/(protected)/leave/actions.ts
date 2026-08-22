"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import {
  cancelLeaveRequest,
  createCompanyHoliday,
  createLeaveRequest,
  deleteCompanyHoliday,
  reviewLeaveRequest,
  updateLeaveLimits,
} from "../../../lib/leave/server/leave-service";
import { parseLeaveLimitForm } from "../../../lib/leave/domain/balance";

export type LeaveActionState = {
  error?: string;
};

function fail(error: unknown): LeaveActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

function revalidateLeave(): void {
  revalidatePath("/leave/requests");
  revalidatePath("/leave/history");
  revalidatePath("/leave/balances");
  revalidatePath("/roster/current");
  revalidatePath("/attendance");
}

export async function createLeaveRequestAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    await createLeaveRequest(getPrismaClient(), {
      actorId: actor.id,
      leaveType: String(formData.get("leaveType") ?? ""),
      startDate: String(formData.get("startDate") ?? ""),
      endDate: String(formData.get("endDate") ?? ""),
      reason: String(formData.get("reason") ?? ""),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function cancelLeaveRequestAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["CS_EXECUTIVE"]);
    await cancelLeaveRequest(getPrismaClient(), {
      actorId: actor.id,
      requestId: String(formData.get("requestId") ?? ""),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function reviewLeaveRequestAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const decision = String(formData.get("decision") ?? "");
    if (decision !== "APPROVED" && decision !== "REJECTED") {
      return { error: "Choose approve or reject." };
    }
    await reviewLeaveRequest(getPrismaClient(), {
      actorId: actor.id,
      requestId: String(formData.get("requestId") ?? ""),
      decision,
      reviewNote: String(formData.get("reviewNote") ?? ""),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function createCompanyHolidayAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await createCompanyHoliday(getPrismaClient(), {
      actorId: actor.id,
      date: String(formData.get("date") ?? ""),
      name: String(formData.get("name") ?? ""),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function deleteCompanyHolidayAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await deleteCompanyHoliday(getPrismaClient(), {
      actorId: actor.id,
      date: String(formData.get("date") ?? ""),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function updateLeaveLimitsAction(
  _previous: LeaveActionState,
  formData: FormData,
): Promise<LeaveActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await updateLeaveLimits(getPrismaClient(), {
      actorId: actor.id,
      userId: String(formData.get("userId") ?? ""),
      limits: parseLeaveLimitForm(formData),
    });
    revalidateLeave();
    return {};
  } catch (error) {
    return fail(error);
  }
}
