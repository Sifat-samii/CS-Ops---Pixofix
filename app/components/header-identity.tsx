"use client";

import { AlertTriangle, ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  clockInAction,
  signOffAction,
  startOvertimeAction,
  type AttendanceClockState,
} from "../(protected)/attendance/actions";
import type { ClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { AvailabilityStatus } from "../../lib/availability/domain/status";
import type { AuthenticatedUser } from "../../lib/auth/guards";
import { AvailabilityPicker } from "./availability-status";
import { PresenceAvatar } from "./presence-mark";
import { usePresenceRefresh } from "./presence-provider";
import { PendingButton } from "./pending-button";
import { UserAvatar } from "./user-avatar";

const clockInitialState: AttendanceClockState = {};

export function HeaderIdentity({
  availabilityStatus,
  clockMenu,
  user,
}: {
  availabilityStatus: AvailabilityStatus | null;
  clockMenu: ClockMenuState;
  user: AuthenticatedUser;
}) {
  const label = `${user.name}, ${user.designation}, ${user.employeeId}`;
  if (clockMenu.action === "hidden") {
    return <IdentityChip label={label} user={user} />;
  }
  return (
    <ClockChip
      availabilityStatus={availabilityStatus}
      clockMenu={clockMenu}
      label={label}
      user={user}
    />
  );
}

function ClockChip({
  availabilityStatus,
  clockMenu,
  label,
  user,
}: {
  availabilityStatus: AvailabilityStatus | null;
  clockMenu: ClockMenuState;
  label: string;
  user: AuthenticatedUser;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current?.contains(event.target as Node)) {
        return;
      }
      setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className={`flex min-w-0 max-w-64 shrink-0 items-center gap-2.5 rounded-xl border py-1.5 pr-2.5 pl-1.5 text-left shadow-sm transition hover:border-accent/25 hover:bg-hover-fill ${
          clockMenu.action === "present" || clockMenu.action === "shiftEnd"
            ? "border-accent/45 bg-accent/8 ring-2 ring-accent/20"
            : "border-border bg-white/[0.03]"
        }`}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <IdentityAvatar user={user} />
        <IdentityText user={user} />
        <ChevronDown
          aria-hidden
          className={`ml-auto shrink-0 text-muted transition ${open ? "rotate-180" : ""}`}
          size={14}
          strokeWidth={1.75}
        />
      </button>
      {clockMenu.action === "present" && !open ? (
        <PresentAttendanceReminder
          onOpenMenu={() => setOpen(true)}
          shiftName={clockMenu.shiftName}
        />
      ) : null}
      {clockMenu.action === "shiftEnd" && !open ? (
        <ShiftEndReminder clockMenu={clockMenu} />
      ) : null}
      {clockMenu.overtimeNotice === "started" && !open ? (
        <OvertimeStartedReminder shiftName={clockMenu.shiftName} />
      ) : null}
      {clockMenu.overtimeNotice === "ended" && !open ? (
        <SignOffAttendanceReminder
          onOpenMenu={() => setOpen(true)}
          shiftName={clockMenu.shiftName}
        />
      ) : null}
      {open ? (
        <div
          className="absolute top-full right-0 z-30 mt-2 w-60 rounded-xl border border-border bg-elevated p-2 shadow-[0_16px_40px_rgb(0_0_0_/_0.4)]"
          id={menuId}
          role="menu"
        >
          <IdentityMenuBody
            availabilityStatus={availabilityStatus}
            clockMenu={clockMenu}
          />
        </div>
      ) : null}
    </div>
  );
}

function PresentAttendanceReminder({
  onOpenMenu,
  shiftName,
}: {
  onOpenMenu: () => void;
  shiftName: string | null;
}) {
  return (
    <button
      aria-labelledby="present-reminder-title"
      className="absolute top-[calc(100%+8px)] right-0 z-40 w-56 rounded-xl border border-accent/30 bg-elevated px-3 py-2.5 text-left shadow-[0_12px_32px_rgb(0_0_0_/_0.35)] transition hover:border-accent/45 hover:bg-elevated/95"
      onClick={onOpenMenu}
      type="button"
    >
      <span
        aria-hidden
        className="absolute -top-1.5 right-8 h-0 w-0 border-r-[7px] border-b-[7px] border-l-[7px] border-r-transparent border-b-accent/30 border-l-transparent"
      />
      <span
        aria-hidden
        className="absolute -top-[5px] right-8 h-0 w-0 border-r-[6px] border-b-[6px] border-l-[6px] border-r-transparent border-b-elevated border-l-transparent"
      />
      <p
        className="text-[12px] font-semibold tracking-tight text-text-primary"
        id="present-reminder-title"
      >
        Start your day
      </p>
      <p className="mt-0.5 text-[11px] leading-5 text-muted">
        Open your profile and tap{" "}
        <span className="font-medium text-success">Present</span> to give
        attendance.
      </p>
      {shiftName ? (
        <p className="mt-1 text-[10px] font-medium tracking-wide text-accent uppercase">
          {shiftName} shift
        </p>
      ) : null}
    </button>
  );
}

function reminderCardClass() {
  return "absolute top-[calc(100%+8px)] right-0 z-40 w-56 rounded-xl border border-accent/30 bg-elevated px-3 py-2.5 text-left shadow-[0_12px_32px_rgb(0_0_0_/_0.35)]";
}

function ReminderCaret() {
  return (
    <>
      <span
        aria-hidden
        className="absolute -top-1.5 right-8 h-0 w-0 border-r-[7px] border-b-[7px] border-l-[7px] border-r-transparent border-b-accent/30 border-l-transparent"
      />
      <span
        aria-hidden
        className="absolute -top-[5px] right-8 h-0 w-0 border-r-[6px] border-b-[6px] border-l-[6px] border-r-transparent border-b-elevated border-l-transparent"
      />
    </>
  );
}

function SignOffAttendanceReminder({
  onOpenMenu,
  shiftName,
}: {
  onOpenMenu: () => void;
  shiftName: string | null;
}) {
  return (
    <button
      aria-labelledby="signoff-reminder-title"
      className={`${reminderCardClass()} transition hover:border-accent/45 hover:bg-elevated/95`}
      onClick={onOpenMenu}
      type="button"
    >
      <ReminderCaret />
      <p
        className="text-[12px] font-semibold tracking-tight text-text-primary"
        id="signoff-reminder-title"
      >
        Shift ended
      </p>
      <p className="mt-0.5 text-[11px] leading-5 text-muted">
        Open your profile and tap{" "}
        <span className="font-medium text-text-primary">Sign off</span>.
      </p>
      {shiftName ? (
        <p className="mt-1 text-[10px] font-medium tracking-wide text-accent uppercase">
          {shiftName} shift
        </p>
      ) : null}
    </button>
  );
}

function OvertimeStartedReminder({ shiftName }: { shiftName: string | null }) {
  return (
    <div className={reminderCardClass()} role="status">
      <ReminderCaret />
      <p className="text-[12px] font-semibold tracking-tight text-text-primary">
        Your overtime has started
      </p>
      <p className="mt-0.5 text-[11px] leading-5 text-muted">
        Extra hours are counting until you sign off. Admin still has to approve
        self-started overtime.
      </p>
      {shiftName ? (
        <p className="mt-1 text-[10px] font-medium tracking-wide text-accent uppercase">
          {shiftName} shift
        </p>
      ) : null}
    </div>
  );
}

function ShiftEndReminder({ clockMenu }: { clockMenu: ClockMenuState }) {
  return (
    <div className={`${reminderCardClass()} w-60 space-y-2`} role="group">
      <ReminderCaret />
      <p className="text-[12px] font-semibold tracking-tight text-text-primary">
        Shift ended
      </p>
      <p className="text-[11px] leading-5 text-muted">
        Sign off, or start overtime if you are still working.
      </p>
      {clockMenu.shiftName ? (
        <p className="text-[10px] font-medium tracking-wide text-accent uppercase">
          {clockMenu.shiftName} shift
        </p>
      ) : null}
      <ShiftEndControls clockMenu={clockMenu} compact />
    </div>
  );
}

function ShiftEndControls({
  clockMenu,
  compact = false,
}: {
  clockMenu: ClockMenuState;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-2" : "space-y-2"}>
      <SignOffControl
        assignedTicketCount={clockMenu.assignedTicketCount}
        blocksSignOff={clockMenu.blocksSignOff}
      />
      <StartOvertimeControl />
    </div>
  );
}

function StartOvertimeControl() {
  const router = useRouter();
  const refreshPresence = usePresenceRefresh();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [state, formAction] = useActionState(
    async (previous: AttendanceClockState) => {
      const result = await startOvertimeAction(previous);
      if (!result.error) {
        await refreshPresence();
        router.refresh();
        setConfirmOpen(false);
      }
      return result;
    },
    clockInitialState,
  );

  return (
    <>
      <button
        className="ui-btn w-full border border-accent/35 bg-accent/10 px-3 py-2 text-[13px] font-medium text-text-primary hover:bg-accent/15"
        onClick={() => setConfirmOpen(true)}
        role="menuitem"
        type="button"
      >
        Start Overtime
      </button>
      {confirmOpen ? (
        <StartOvertimeConfirmDialog
          error={state.error}
          formAction={formAction}
          onClose={() => setConfirmOpen(false)}
        />
      ) : null}
      <p aria-live="polite" className="min-h-4 px-1 text-xs text-danger">
        {state.error ?? ""}
      </p>
    </>
  );
}

function StartOvertimeConfirmDialog({
  error,
  formAction,
  onClose,
}: {
  error?: string;
  formAction: (payload: FormData) => void;
  onClose: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="ui-panel w-full max-w-md p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight" id={titleId}>
              Start overtime?
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Extra time starts now and stays Online until you sign off. Admin
              must approve these hours on Overtime before they count.
            </p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted transition hover:bg-hover-fill"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden size={18} />
          </button>
        </div>
        <form
          action={formAction}
          className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
        >
          <button
            className="ui-btn px-4 py-2 text-[13px]"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <PendingButton
            className="ui-btn border-transparent bg-accent px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent/85"
            pendingLabel="Starting…"
          >
            Start Overtime
          </PendingButton>
        </form>
        <p aria-live="polite" className="mt-3 min-h-4 text-xs text-danger">
          {error ?? ""}
        </p>
      </div>
    </div>
  );
}

function IdentityMenuBody({
  availabilityStatus,
  clockMenu,
}: {
  availabilityStatus: AvailabilityStatus | null;
  clockMenu: ClockMenuState;
}) {
  const showStatus = availabilityStatus !== null;
  const showAttendance =
    clockMenu.action === "present" ||
    clockMenu.action === "signOff" ||
    clockMenu.action === "shiftEnd";

  if (!showStatus && !showAttendance) {
    return (
      <p className="px-2 py-2 text-sm text-muted" role="status">
        {clockMenu.message ?? "No shift to clock in."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {showStatus ? (
        <section aria-label="Status">
          <MenuSectionLabel>Status</MenuSectionLabel>
          <AvailabilityPicker status={availabilityStatus} />
        </section>
      ) : null}
      {showStatus && showAttendance ? <MenuDivider /> : null}
      {showAttendance ? (
        <section aria-label="Attendance">
          <MenuSectionLabel>Attendance</MenuSectionLabel>
          <ClockMenuBody clockMenu={clockMenu} />
        </section>
      ) : null}
    </div>
  );
}

function MenuSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="px-2 pb-1 text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
      {children}
    </p>
  );
}

function MenuDivider() {
  return <div aria-hidden className="mx-1 border-t border-border" />;
}

function ClockMenuBody({ clockMenu }: { clockMenu: ClockMenuState }) {
  if (clockMenu.action === "present") {
    return <PresentControl />;
  }
  if (clockMenu.action === "shiftEnd") {
    return <ShiftEndControls clockMenu={clockMenu} />;
  }
  if (clockMenu.action === "signOff") {
    return (
      <SignOffControl
        assignedTicketCount={clockMenu.assignedTicketCount}
        blocksSignOff={clockMenu.blocksSignOff}
      />
    );
  }
  return null;
}

function PresentControl() {
  const router = useRouter();
  const refreshPresence = usePresenceRefresh();
  const [state, formAction] = useActionState(
    async (previous: AttendanceClockState) => {
      const result = await clockInAction(previous);
      if (!result.error) {
        await refreshPresence();
        router.refresh();
      }
      return result;
    },
    clockInitialState,
  );

  return (
    <form action={formAction} className="space-y-2">
      <PendingButton
        className="ui-btn w-full border border-success/35 bg-success px-3 py-2 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.14)] hover:bg-success/90"
        pendingLabel="Clocking in…"
        role="menuitem"
      >
        Present
      </PendingButton>
      <p aria-live="polite" className="min-h-4 px-1 text-xs text-danger">
        {state.error ?? ""}
      </p>
    </form>
  );
}

function SignOffControl({
  assignedTicketCount,
  blocksSignOff,
}: {
  assignedTicketCount: number;
  blocksSignOff: boolean;
}) {
  const router = useRouter();
  const refreshPresence = usePresenceRefresh();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [state, formAction] = useActionState(
    async (previous: AttendanceClockState) => {
      const result = await signOffAction(previous);
      if (!result.error) {
        await refreshPresence();
        router.refresh();
        setConfirmOpen(false);
      }
      return result;
    },
    clockInitialState,
  );

  return (
    <>
      <button
        className="ui-btn w-full border border-border bg-white/[0.03] px-3 py-2 text-[13px] font-medium text-text-primary hover:bg-hover-fill"
        onClick={() => setConfirmOpen(true)}
        role="menuitem"
        type="button"
      >
        Sign off
      </button>
      {confirmOpen ? (
        <SignOffConfirmDialog
          assignedTicketCount={assignedTicketCount}
          blocksSignOff={blocksSignOff}
          error={state.error}
          formAction={formAction}
          onClose={() => setConfirmOpen(false)}
        />
      ) : null}
    </>
  );
}

function SignOffConfirmDialog({
  assignedTicketCount,
  blocksSignOff,
  error,
  formAction,
  onClose,
}: {
  assignedTicketCount: number;
  blocksSignOff: boolean;
  error?: string;
  formAction: (payload: FormData) => void;
  onClose: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const ticketLabel =
    assignedTicketCount === 1
      ? "1 assigned ticket"
      : `${assignedTicketCount} assigned tickets`;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="ui-panel w-full max-w-md p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight" id={titleId}>
              {blocksSignOff ? "Cannot sign off" : "Sign off?"}
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {blocksSignOff
                ? "Close your remaining tickets or complete an acknowledged handover before leaving."
                : "End your shift and stop receiving new ticket assignments until you clock in again."}
            </p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted transition hover:bg-hover-fill"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden size={18} />
          </button>
        </div>

        {blocksSignOff ? (
          <div className="mb-4 flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3.5">
            <AlertTriangle
              aria-hidden
              className="mt-0.5 shrink-0 text-warning"
              size={18}
              strokeWidth={1.75}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-warning">
                You still have {ticketLabel} and/or a handover waiting for
                acknowledgment
              </p>
              <p className="mt-1 text-sm leading-6 text-warning/85">
                Tickets stay assigned to you until the incoming executive
                accepts the handover.
              </p>
            </div>
          </div>
        ) : null}

        {blocksSignOff ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              className="ui-btn px-4 py-2 text-[13px]"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
            <Link
              className="ui-btn border-transparent bg-accent px-4 py-2 text-center text-[13px] font-semibold text-white hover:bg-accent/85"
              href="/workspace/handover"
            >
              Open handover
            </Link>
          </div>
        ) : (
          <form
            action={formAction}
            className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
          >
            <button
              className="ui-btn px-4 py-2 text-[13px]"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <PendingButton
              className="ui-btn border-transparent bg-danger px-4 py-2 text-[13px] font-semibold text-white hover:bg-danger/85"
              pendingLabel="Signing off…"
            >
              Sign off
            </PendingButton>
          </form>
        )}
        <p aria-live="polite" className="mt-3 min-h-4 text-xs text-danger">
          {error ?? ""}
        </p>
      </div>
    </div>
  );
}

function IdentityChip({
  label,
  user,
}: {
  label: string;
  user: AuthenticatedUser;
}) {
  return (
    <div
      aria-label={label}
      className="flex min-w-0 max-w-64 shrink-0 items-center gap-2.5 rounded-lg border border-border bg-white/[0.03] py-1 pr-3 pl-1.5"
    >
      <IdentityAvatar user={user} />
      <IdentityText user={user} />
    </div>
  );
}

function IdentityAvatar({ user }: { user: AuthenticatedUser }) {
  return (
    <PresenceAvatar pipSize="md" userId={user.id}>
      <UserAvatar name={user.name} priority userId={user.id} />
    </PresenceAvatar>
  );
}

function IdentityText({ user }: { user: AuthenticatedUser }) {
  return (
    <div className="min-w-0 text-left max-sm:hidden">
      <p className="truncate text-[13px] leading-5 font-semibold tracking-tight">
        {user.name}
      </p>
      <p className="truncate text-[11px] leading-4 text-muted">
        <span>{user.designation}</span>
        <span className="text-muted/50"> · </span>
        <span>{user.employeeId}</span>
      </p>
    </div>
  );
}
