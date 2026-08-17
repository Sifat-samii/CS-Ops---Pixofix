import type { AppRole } from "../../auth/authorization";
import { TEAM_ERRORS } from "./errors";

export type TeamAccountStatus = "PENDING_ACTIVATION" | "ACTIVE" | "DISABLED";

export const DEACTIVATE_CONFIRMATION = "Deactivate";

export function matchesDeactivateConfirmation(value: string): boolean {
  return value === DEACTIVATE_CONFIRMATION;
}

export type TeamAccountTarget = {
  id: string;
  role: AppRole;
  accountStatus: TeamAccountStatus;
  hasCredential: boolean;
};

function assertNotSelf(actorId: string, targetId: string): void {
  if (actorId === targetId) {
    throw new Error(TEAM_ERRORS.SELF_TARGET);
  }
}

function isLastActiveAdmin(
  target: Pick<TeamAccountTarget, "role" | "accountStatus">,
  activeAdminCount: number,
): boolean {
  return (
    target.role === "ADMIN" &&
    target.accountStatus === "ACTIVE" &&
    activeAdminCount <= 1
  );
}

export function assertCanResetPassword(input: {
  actorId: string;
  targetId: string;
}): void {
  assertNotSelf(input.actorId, input.targetId);
}

export function assertCanChangeRole(input: {
  actorId: string;
  target: TeamAccountTarget;
  nextRole: AppRole;
  activeAdminCount: number;
}): void {
  assertNotSelf(input.actorId, input.target.id);
  if (input.nextRole === input.target.role) {
    return;
  }
  if (input.nextRole !== "ADMIN" && isLastActiveAdmin(input.target, input.activeAdminCount)) {
    throw new Error(TEAM_ERRORS.LAST_ADMIN);
  }
}

export function assertCanChangeStatus(input: {
  actorId: string;
  target: TeamAccountTarget;
  nextStatus: Exclude<TeamAccountStatus, "PENDING_ACTIVATION">;
  activeAdminCount?: number;
}): void {
  assertNotSelf(input.actorId, input.target.id);
  if (
    input.nextStatus === "ACTIVE" &&
    input.target.accountStatus !== "ACTIVE" &&
    input.target.accountStatus !== "DISABLED"
  ) {
    throw new Error(TEAM_ERRORS.STATUS_NOT_TOGGLEABLE);
  }
  if (input.nextStatus === input.target.accountStatus) {
    return;
  }
  if (input.nextStatus === "ACTIVE" && !input.target.hasCredential) {
    throw new Error(TEAM_ERRORS.ENABLE_WITHOUT_PASSWORD);
  }
  if (
    input.nextStatus === "DISABLED" &&
    isLastActiveAdmin(input.target, input.activeAdminCount ?? 0)
  ) {
    throw new Error(TEAM_ERRORS.LAST_ADMIN);
  }
}
