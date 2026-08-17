import type { LeaveRequestStatus, LeaveType } from "../../lib/leave/domain/errors";
import { LEAVE_TYPE_LABELS } from "../../lib/hr/presenters";
import { leaveHistoryStatusLabel } from "../../lib/leave/domain/display";

const TYPE_PILL: Record<LeaveType, string> = {
  ANNUAL: "border-accent/30 bg-accent/10 text-accent",
  SICK: "border-warning/30 bg-warning/10 text-warning",
  CASUAL: "border-accent/30 bg-accent/10 text-accent",
  UNPAID: "border-border bg-white/5 text-muted",
  EARLY: "border-cyan/30 bg-cyan/10 text-cyan",
};

const STATUS_PILL: Record<string, string> = {
  Pending: "border-warning/30 bg-warning/10 text-warning",
  Approved: "border-success/30 bg-success/10 text-success",
  Rejected: "border-danger/30 bg-danger/10 text-danger",
  Completed: "border-success/30 bg-success/10 text-success",
  Cancelled: "border-border bg-white/5 text-muted",
};

export function LeaveTypePill({ type }: { type: LeaveType }) {
  return (
    <span
      className={`ui-pill border ${TYPE_PILL[type]}`}
    >
      {LEAVE_TYPE_LABELS[type]}
    </span>
  );
}

export function LeaveStatusPill({
  status,
  completed,
}: {
  status: LeaveRequestStatus;
  completed?: boolean;
}) {
  const label = completed
    ? leaveHistoryStatusLabel(status)
    : status === "PENDING"
      ? "Pending"
      : status === "APPROVED"
        ? "Approved"
        : status === "REJECTED"
          ? "Rejected"
          : "Cancelled";
  return (
    <span
      className={`ui-pill border ${STATUS_PILL[label]}`}
    >
      {label}
    </span>
  );
}
