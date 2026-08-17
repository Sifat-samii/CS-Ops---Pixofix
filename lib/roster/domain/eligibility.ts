import type { AppRole } from "../../auth/authorization";

export function isShiftEligibleRole(role: AppRole): boolean {
  return role === "CS_EXECUTIVE";
}
