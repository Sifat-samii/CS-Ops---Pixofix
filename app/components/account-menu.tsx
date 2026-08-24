"use client";

import { BookOpen, ChevronUp, LogOut, Moon, Sun, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import {
  applyAppearance,
  readStoredAppearance,
  toggleAppearance,
  type Appearance,
} from "../../lib/theme/appearance";
import { logoutAction } from "../(protected)/actions";
import { UserAvatar } from "./user-avatar";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";

const itemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-text-primary/90 transition hover:bg-[var(--hover-fill)]";

export function AccountMenu({
  onNavigate,
  pathname,
  userName,
  userDesignation,
  userEmployeeId,
  userId,
}: {
  onNavigate?: () => void;
  pathname: string;
  userName: string;
  userId: string;
  userDesignation: string;
  userEmployeeId: string;
}) {
  const [open, setOpen] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>("dark");
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const profileActive = pathname === "/profile";
  const sopActive = pathname === "/sop";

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

  function switchAppearance() {
    const next = toggleAppearance(appearance);
    setAppearance(next);
    applyAppearance(next);
  }

  return (
    <div className="relative" ref={rootRef}>
      {open ? (
        <div
          className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-xl border border-border bg-elevated p-1 shadow-[0_16px_40px_rgb(0_0_0_/_0.4)]"
          id={menuId}
          role="menu"
        >
          <Link
            aria-current={profileActive ? "page" : undefined}
            className={`${itemClass} ${profileActive ? "bg-accent/15 font-medium text-accent hover:bg-accent/15" : ""}`}
            href="/profile"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            role="menuitem"
          >
            <MenuGlyph>
              <User aria-hidden size={13} strokeWidth={1.75} />
            </MenuGlyph>
            Profile
          </Link>
          <div aria-hidden className="mx-2 my-1 h-px bg-border" />
          <Link
            aria-current={sopActive ? "page" : undefined}
            className={`${itemClass} ${
              sopActive
                ? "bg-accent/15 font-medium text-accent hover:bg-accent/15"
                : ""
            }`}
            href="/sop"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            role="menuitem"
          >
            <MenuGlyph>
              <BookOpen aria-hidden size={13} strokeWidth={1.75} />
            </MenuGlyph>
            SOP
          </Link>
          <button
            className={itemClass}
            onClick={switchAppearance}
            role="menuitem"
            type="button"
          >
            <MenuGlyph>
              {appearance === "dark" ? (
                <Moon aria-hidden size={13} strokeWidth={1.75} />
              ) : (
                <Sun aria-hidden size={13} strokeWidth={1.75} />
              )}
            </MenuGlyph>
            <span className="flex-1">
              {appearance === "dark" ? "Dark mode" : "Light mode"}
            </span>
            <span
              aria-hidden
              className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${
                appearance === "dark" ? "bg-accent" : "bg-border"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                  appearance === "dark" ? "translate-x-3" : ""
                }`}
              />
            </span>
          </button>
          <div aria-hidden className="mx-2 my-1 h-px bg-border" />
          <form action={logoutAction}>
            <LogoutMenuItem />
          </form>
        </div>
      ) : null}

      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${userName}`}
        className={`flex w-full items-center gap-2.5 rounded-xl border px-1.5 py-1.5 text-left transition ${
          open
            ? "border-border bg-elevated"
            : "border-transparent hover:border-border hover:bg-[var(--hover-fill)]"
        }`}
        onClick={() => {
          if (!open) {
            setAppearance(readStoredAppearance());
          }
          setOpen((current) => !current);
        }}
        type="button"
      >
        <PresenceAvatar pipSize="md" userId={userId}>
          <UserAvatar name={userName} userId={userId} />
        </PresenceAvatar>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold tracking-tight">
            <span className="truncate">{userName}</span>
            <PresenceLabel
              className="shrink-0 text-[11px] font-medium"
              userId={userId}
            />
          </span>
          <span className="block truncate text-[11px] leading-4 text-muted">
            {userDesignation}
            <span className="text-muted/50">{" \u00b7 "}</span>
            {userEmployeeId}
          </span>
        </span>
        <ChevronUp
          aria-hidden
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          size={14}
          strokeWidth={1.75}
        />
      </button>
    </div>
  );
}

function MenuGlyph({ children }: { children: ReactNode }) {
  return (
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[var(--hover-fill)] text-current">
      {children}
    </span>
  );
}

function LogoutMenuItem() {
  const { pending } = useFormStatus();
  return (
    <button
      className={`${itemClass} text-danger hover:bg-danger/10 hover:text-danger`}
      disabled={pending}
      role="menuitem"
      type="submit"
    >
      <MenuGlyph>
        <LogOut aria-hidden size={13} strokeWidth={1.75} />
      </MenuGlyph>
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
