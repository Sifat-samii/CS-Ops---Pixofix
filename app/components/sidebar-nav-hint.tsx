"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { sidebarHintPosition } from "../../lib/theme/sidebar";

const SHOW_DELAY_MS = 80;
const HIDE_DELAY_MS = 140;

let activeHint: { current: () => void } | null = null;

export function SidebarNavHint({
  children,
  className = "w-full",
  disabled = false,
  label,
  menu,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  label: string;
  menu?: ReactNode;
}) {
  const hintId = useId();
  const triggerRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const showTimer = useRef<number>(0);
  const hideTimer = useRef<number>(0);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0 });
  // Every dependency of this callback is render-stable, so the first-render
  // closure stays correct and the ref never needs rewriting.
  const dismiss = useRef(() => {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(hideTimer.current);
    setOpen(false);
  });

  useEffect(() => {
    return () => {
      window.clearTimeout(showTimer.current);
      window.clearTimeout(hideTimer.current);
      if (activeHint === dismiss) {
        activeHint = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    function updatePosition() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      setCoords(sidebarHintPosition(rect, { height: window.innerHeight }));
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dismiss.current();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (disabled) {
    return children;
  }

  function place() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      setCoords(sidebarHintPosition(rect, { height: window.innerHeight }));
    }
  }

  function show(immediate = false) {
    window.clearTimeout(hideTimer.current);
    window.clearTimeout(showTimer.current);
    place();

    function reveal() {
      if (activeHint !== dismiss) {
        activeHint?.current();
      }
      activeHint = dismiss;
      setOpen(true);
    }

    if (immediate) {
      reveal();
      return;
    }
    showTimer.current = window.setTimeout(reveal, SHOW_DELAY_MS);
  }

  function hide() {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setOpen(false);
      if (activeHint === dismiss) {
        activeHint = null;
      }
    }, HIDE_DELAY_MS);
  }

  return (
    <div
      className={className}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (
          event.currentTarget.contains(next) ||
          hintRef.current?.contains(next)
        ) {
          return;
        }
        hide();
      }}
      onFocus={() => show(true)}
      onPointerEnter={() => show()}
      onPointerLeave={hide}
      ref={triggerRef}
    >
      <div aria-describedby={open ? hintId : undefined}>{children}</div>
      {open
        ? createPortal(
            <div
              className="pointer-events-auto fixed z-50 flex -translate-y-1/2"
              onPointerEnter={() => show(true)}
              onPointerLeave={hide}
              ref={hintRef}
              style={{ left: coords.left, top: coords.top }}
            >
              <span aria-hidden className="w-2.5 shrink-0" />
              <div
                className={`sidebar-hint-panel rounded-xl text-[13px] text-text-primary ${
                  menu
                    ? "min-w-[12.5rem] p-1.5"
                    : "whitespace-nowrap px-2.5 py-1.5 font-medium"
                }`}
                id={hintId}
                role={menu ? "menu" : "tooltip"}
              >
                {menu ? (
                  <>
                    <p className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      {label}
                    </p>
                    {menu}
                  </>
                ) : (
                  label
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
