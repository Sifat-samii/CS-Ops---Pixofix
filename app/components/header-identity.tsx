"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";

import {
  clockInAction,
  signOffAction,
  type AttendanceClockState,
} from "../(protected)/attendance/actions";
import type { ClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { AuthenticatedUser } from "../../lib/auth/guards";
import { avatarColor, personInitials } from "../../lib/team/server/presenters";
import { PendingButton } from "./pending-button";

const initialState: AttendanceClockState = {};

export function HeaderIdentity({
  clockMenu,
  user,
}: {
  clockMenu: ClockMenuState;
  user: AuthenticatedUser;
}) {
  const label = `${user.name}, ${user.designation}, ${user.employeeId}`;
  if (clockMenu.action === "hidden") {
    return <IdentityChip label={label} user={user} />;
  }
  return <ClockChip clockMenu={clockMenu} label={label} user={user} />;
}

function ClockChip({
  clockMenu,
  label,
  user,
}: {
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
        className="flex min-w-0 max-w-64 shrink-0 items-center gap-2.5 rounded-lg border border-border bg-white/[0.03] py-1 pr-3 pl-1.5 text-left"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <IdentityAvatar user={user} />
        <IdentityText user={user} />
      </button>
      {open ? (
        <div
          className="absolute top-full right-0 z-30 mt-2 w-56 rounded-xl border border-border bg-elevated p-2 shadow-[0_16px_40px_rgb(0_0_0_/_0.4)]"
          id={menuId}
          role="menu"
        >
          <ClockMenuBody clockMenu={clockMenu} />
        </div>
      ) : null}
    </div>
  );
}

function ClockMenuBody({ clockMenu }: { clockMenu: ClockMenuState }) {
  if (clockMenu.action === "present") {
    return (
      <ClockForm action={clockInAction}>
        <PendingButton
          className="ui-btn w-full border-transparent bg-success px-3 py-2 font-semibold text-white hover:bg-success/80"
          pendingLabel="Clocking in…"
        >
          Present
        </PendingButton>
      </ClockForm>
    );
  }
  if (clockMenu.action === "signOff") {
    return (
      <ClockForm action={signOffAction}>
        <PendingButton className="ui-btn w-full px-3 py-2" pendingLabel="Signing off…">
          Sign off
        </PendingButton>
      </ClockForm>
    );
  }
  return (
    <p className="px-2 py-2 text-sm text-muted" role="status">
      {clockMenu.message ?? "No shift to clock in."}
    </p>
  );
}

function ClockForm({
  action,
  children,
}: {
  action: (
    previous: AttendanceClockState,
  ) => Promise<AttendanceClockState>;
  children: ReactNode;
}) {
  const [state, formAction] = useActionState(action, initialState);
  return (
    <form action={formAction} className="space-y-2">
      {children}
      <p aria-live="polite" className="min-h-4 px-1 text-xs text-danger">
        {state.error ?? ""}
      </p>
    </form>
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
    <div
      aria-hidden
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
      style={{ background: avatarColor(user.name) }}
    >
      {personInitials(user.name)}
    </div>
  );
}

function IdentityText({ user }: { user: AuthenticatedUser }) {
  return (
    <div className="min-w-0 text-left">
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
