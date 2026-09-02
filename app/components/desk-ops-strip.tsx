import {
  ArrowRightLeft,
  CircleAlert,
  Clock3,
  Inbox,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { AppRole } from "../../lib/auth/authorization";
import { PRESENCE_TONE } from "../../lib/presence/domain/indicator";
import type { DeskOps } from "../../lib/tickets/server/dashboard";

type Tone = "accent" | "warning" | "success" | "danger" | "muted";

const TONE: Record<Tone, string> = {
  accent: "border-accent/25 bg-accent/[0.07] text-accent",
  warning: "border-warning/25 bg-warning/[0.07] text-warning",
  success: "border-success/25 bg-success/[0.07] text-success",
  danger: "border-danger/30 bg-danger/[0.07] text-danger",
  muted: "border-border bg-white/[0.03] text-muted",
};

export function DeskOpsStrip({ ops, role }: { ops: DeskOps; role: AppRole }) {
  const chips =
    role === "ADMIN" ? adminChips(ops) : executiveChips(ops);
  if (chips.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Shift operations"
      className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-white/[0.02] px-3 py-2.5"
    >
      <span className="ui-kicker mr-1 shrink-0">
        {role === "ADMIN" ? "Desk coverage" : "Your shift"}
      </span>
      {chips}
    </section>
  );
}

function executiveChips(ops: DeskOps): ReactNode[] {
  const chips: ReactNode[] = [];

  if (ops.clockAction === "present") {
    chips.push(
      <Chip
        icon={<CircleAlert aria-hidden size={13} />}
        key="clock"
        tone="warning"
      >
        Not clocked in
        {ops.clockShiftName ? ` · ${ops.clockShiftName} shift` : ""} — use your
        profile chip in the header
      </Chip>,
    );
  } else if (ops.clockAction === "signOff" || ops.clockAction === "shiftEnd") {
    chips.push(
      <Chip icon={<ShieldCheck aria-hidden size={13} />} key="clock" tone="success">
        {ops.clockAction === "shiftEnd"
          ? "Shift ended — sign off or start overtime"
          : `On shift · ${ops.openAssignedCount} ${
              ops.openAssignedCount === 1 ? "open ticket" : "open tickets"
            }`}
      </Chip>,
    );
  } else {
    chips.push(
      <Chip icon={<Clock3 aria-hidden size={13} />} key="clock" tone="muted">
        {ops.clockAction === "signedOff"
          ? "Signed off for this shift"
          : "No shift assigned right now"}
      </Chip>,
    );
  }

  if (ops.blocksSignOff) {
    chips.push(
      <ChipLink
        href="/workspace/handover"
        icon={<CircleAlert aria-hidden size={13} />}
        key="blocked"
        tone="warning"
      >
        Sign-off blocked — hand over open work
      </ChipLink>,
    );
  }

  if (ops.incomingHandovers > 0) {
    chips.push(
      <ChipLink
        href="/workspace/handover"
        icon={<ArrowRightLeft aria-hidden size={13} />}
        key="handover"
        tone="accent"
      >
        {ops.incomingHandovers}{" "}
        {ops.incomingHandovers === 1 ? "handover waiting" : "handovers waiting"}
      </ChipLink>,
    );
  }

  return chips;
}

function adminChips(ops: DeskOps): ReactNode[] {
  const chips: ReactNode[] = [];

  chips.push(
    <ChipLink
      href="/workspace/support-desk?view=unassigned"
      icon={<Inbox aria-hidden size={13} />}
      key="queue"
      tone={ops.queueSize > 0 ? "warning" : "muted"}
    >
      {ops.queueSize} in queue
    </ChipLink>,
  );

  if (ops.presence.length === 0) {
    chips.push(
      <Chip icon={<UsersRound aria-hidden size={13} />} key="presence" tone="muted">
        Nobody is on shift right now
      </Chip>,
    );
  } else {
    chips.push(
      <span
        className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-2.5 py-1.5"
        key="presence"
      >
        <UsersRound aria-hidden className="text-muted" size={13} />
        {ops.presence.map((tally) => (
          <span
            className="inline-flex items-center gap-1 text-xs font-medium text-muted"
            key={tally.state}
          >
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${PRESENCE_TONE[tally.state]}`}
            />
            {tally.label} {tally.count}
          </span>
        ))}
      </span>,
    );
  }

  chips.push(
    <ChipLink
      href="/workspace/handover"
      icon={<ArrowRightLeft aria-hidden size={13} />}
      key="handover"
      tone="muted"
    >
      {ops.handoverBatchesToday}{" "}
      {ops.handoverBatchesToday === 1
        ? "handover batch today"
        : "handover batches today"}
    </ChipLink>,
  );

  return chips;
}

function Chip({
  children,
  icon,
  tone,
}: {
  children: ReactNode;
  icon: ReactNode;
  tone: Tone;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${TONE[tone]}`}
    >
      {icon}
      {children}
    </span>
  );
}

function ChipLink({
  children,
  href,
  icon,
  tone,
}: {
  children: ReactNode;
  href: string;
  icon: ReactNode;
  tone: Tone;
}) {
  return (
    <Link
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:brightness-125 ${TONE[tone]}`}
      href={href}
    >
      {icon}
      {children}
    </Link>
  );
}
