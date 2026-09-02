import type { TicketPriority } from "./priority";
import type { SlaDisplayState } from "./sla-display";
import type { TicketStatus } from "./status";

const STATUS_TAB_TONES: Record<TicketStatus, string> = {
  NEW: "border-cyan/50 bg-cyan/30 text-cyan",
  OPEN: "border-accent/55 bg-accent/30 text-accent",
  PENDING_CUSTOMER: "border-warning/55 bg-warning/35 text-warning",
  ON_HOLD: "border-muted/50 bg-hover-fill text-text-primary",
  RESOLVED: "border-success/55 bg-success/30 text-success",
  CLOSED: "border-border bg-elevated text-muted",
};

export function statusTabTone(status: TicketStatus): string {
  return STATUS_TAB_TONES[status];
}

const STATUS_BADGE_TONES: Record<TicketStatus, string> = {
  NEW: "bg-warning text-white",
  OPEN: "bg-danger text-white",
  PENDING_CUSTOMER: "bg-accent text-white",
  ON_HOLD: "bg-muted text-white",
  RESOLVED: "bg-success text-white",
  CLOSED: "bg-text-primary text-surface",
};

export function statusBadgeTone(status: TicketStatus): string {
  return STATUS_BADGE_TONES[status];
}

const PRIORITY_BADGE_TONES: Record<TicketPriority, string> = {
  CRITICAL: "border border-danger/70 bg-danger/10 text-danger",
  HIGH: "border border-warning/70 bg-warning/10 text-warning",
  MEDIUM: "border border-accent/70 bg-accent/10 text-accent",
  LOW: "border border-muted/60 bg-hover-fill text-muted",
};

export function priorityBadgeTone(priority: TicketPriority): string {
  return PRIORITY_BADGE_TONES[priority];
}

const SLA_BADGE_TONES: Record<SlaDisplayState, string> = {
  healthy: "border border-success/70 bg-success/10 text-success",
  warning: "border border-warning/70 bg-warning/10 text-warning",
  critical: "border border-danger/55 bg-danger/10 text-danger",
  breached: "border border-danger/70 bg-danger/15 text-danger",
};

export function slaBadgeTone(state: SlaDisplayState): string {
  return SLA_BADGE_TONES[state];
}
