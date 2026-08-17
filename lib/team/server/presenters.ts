export type { TeamMemberRecord } from "./team-service";

export function displayContact(value: string | null): string {
  return value && value.trim() !== "" ? value : "Not set";
}

export function displayBlank(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value : "";
}

export function displayJoiningDate(value: Date | null): string {
  if (!value) {
    return "";
  }
  return value.toISOString().slice(0, 10);
}

export function displayJoinedLabel(value: Date | null): string {
  if (!value) {
    return "";
  }
  return `Joined ${value.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })}`;
}

export function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export function avatarColor(name: string): string {
  const colors = ["#3B82F6", "#A855F7", "#38BDF8", "#F59E0B", "#34D399", "#F87171"];
  return colors[name.charCodeAt(0) % colors.length] ?? "#3B82F6";
}

export function permissionsForRole(role: "ADMIN" | "CS_EXECUTIVE"): string[] {
  return role === "ADMIN"
    ? ["User Management", "Ticket assignment", "Team directory", "Support Desk"]
    : ["Support Desk", "Assigned tickets", "Ticket management"];
}

export function displayRole(role: "ADMIN" | "CS_EXECUTIVE"): string {
  return role === "ADMIN" ? "Admin" : "CS Executive";
}

export function displayAccountStatus(
  status: "PENDING_ACTIVATION" | "ACTIVE" | "DISABLED",
): string {
  if (status === "PENDING_ACTIVATION") {
    return "Pending activation";
  }
  return status === "ACTIVE" ? "Active" : "Deactivated";
}

export function displayActiveSessions(count: number): string {
  return count === 1 ? "1 session" : `${count} sessions`;
}

export function displayLastActive(value: Date | null): string {
  if (!value) {
    return "";
  }
  return `${value.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  })} UTC`;
}

export function displayPasswordChanged(
  value: Date | null,
  now: Date = new Date(),
): string {
  if (!value) {
    return "Never changed";
  }
  const days = Math.floor((now.getTime() - value.getTime()) / 86_400_000);
  if (days <= 0) {
    return "Last changed today";
  }
  if (days === 1) {
    return "Last changed 1 day ago";
  }
  return `Last changed ${days} days ago`;
}
