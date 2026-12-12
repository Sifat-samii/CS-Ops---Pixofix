"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import {
  changeTeamRole,
  createTeamUser,
  resetTeamPassword,
  setTeamAccountStatus,
  updateTeamProfile,
} from "../../../lib/team/server/team-service";
import type { AppRole } from "../../../lib/auth/authorization";
import {
  matchesDeactivateConfirmation,
} from "../../../lib/team/domain/account-guards";
import { TEAM_ERRORS } from "../../../lib/team/domain/errors";

export type TeamActionState = {
  error?: string;
};

function fail(error: unknown): TeamActionState {
  return {
    error: actionErrorMessage(error),
  };
}

function submittedField(formData: FormData, name: string): string | undefined {
  return formData.has(name) ? String(formData.get(name) ?? "") : undefined;
}

function revalidateTeam(employeeId?: string): void {
  revalidatePath("/team/profile");
  revalidatePath("/team/user-management");
  revalidatePath("/workspace/assignment");
  revalidatePath("/profile");
  if (employeeId) {
    revalidatePath(`/team/profile/${employeeId}`);
  }
}

export async function updateTeamProfileAction(
  _previous: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const employeeId = String(formData.get("employeeId") ?? "");
    await updateTeamProfile(getPrismaClient(), {
      actorId: actor.id,
      employeeId,
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      designation: String(formData.get("designation") ?? ""),
      email: submittedField(formData, "email"),
      phone: submittedField(formData, "phone"),
      joiningDate: submittedField(formData, "joiningDate"),
      department: submittedField(formData, "department"),
      teamLabel: submittedField(formData, "teamLabel"),
      managerName: submittedField(formData, "managerName"),
      timeZone: submittedField(formData, "timeZone"),
      location: submittedField(formData, "location"),
      birthDate: submittedField(formData, "birthDate"),
      nationalId: submittedField(formData, "nationalId"),
      emergencyContact: submittedField(formData, "emergencyContact"),
      gender: submittedField(formData, "gender"),
    });
    revalidateTeam(employeeId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function createTeamUserAction(
  _previous: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    await createTeamUser(getPrismaClient(), {
      actorId: actor.id,
      employeeId: String(formData.get("employeeId") ?? ""),
      name: String(formData.get("name") ?? ""),
      designation: String(formData.get("designation") ?? ""),
      role: String(formData.get("role") ?? "") as AppRole,
      password: String(formData.get("password") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      joiningDate: String(formData.get("joiningDate") ?? ""),
    });
    revalidateTeam();
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function changeTeamRoleAction(
  _previous: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const employeeId = String(formData.get("employeeId") ?? "");
    await changeTeamRole(getPrismaClient(), {
      actorId: actor.id,
      employeeId,
      nextRole: String(formData.get("nextRole") ?? "") as AppRole,
    });
    revalidateTeam(employeeId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function resetTeamPasswordAction(
  _previous: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const employeeId = String(formData.get("employeeId") ?? "");
    await resetTeamPassword(getPrismaClient(), {
      actorId: actor.id,
      employeeId,
      password: String(formData.get("password") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    });
    revalidateTeam(employeeId);
    return {};
  } catch (error) {
    return fail(error);
  }
}

export async function setTeamAccountStatusAction(
  _previous: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  try {
    const actor = await requireRole(["ADMIN"]);
    const employeeId = String(formData.get("employeeId") ?? "");
    const nextStatus = String(formData.get("nextStatus") ?? "");
    if (nextStatus !== "ACTIVE" && nextStatus !== "DISABLED") {
      return { error: "Choose enable or disable." };
    }
    if (
      nextStatus === "DISABLED" &&
      !matchesDeactivateConfirmation(String(formData.get("confirmText") ?? ""))
    ) {
      return { error: TEAM_ERRORS.DEACTIVATE_CONFIRMATION };
    }
    await setTeamAccountStatus(getPrismaClient(), {
      actorId: actor.id,
      employeeId,
      nextStatus,
    });
    revalidateTeam(employeeId);
    return {};
  } catch (error) {
    return fail(error);
  }
}
