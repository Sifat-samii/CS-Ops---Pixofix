import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import { displayAccountStatus } from "../../lib/team/server/presenters";

export function StatusPill({
  status,
}: {
  status: TeamMemberRecord["accountStatus"];
}) {
  const tone =
    status === "ACTIVE"
      ? "border-success/30 bg-success/10 text-success"
      : status === "DISABLED"
        ? "border-danger/30 bg-danger/10 text-danger"
        : "border-warning/30 bg-warning/10 text-warning";
  return (
    <span
      className={`ui-pill border ${tone}`}
    >
      {displayAccountStatus(status)}
    </span>
  );
}
