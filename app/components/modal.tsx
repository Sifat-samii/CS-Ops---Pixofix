"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function ModalSurface({
  children, className, label, labelledBy, describedBy, onClose,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={`ui-modal ${className ?? ""}`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')].filter(el => el.getClientRects().length && !el.closest('[hidden], [inert]'));
        const target = event.shiftKey ? controls.at(-1) : controls[0];
        if (document.activeElement === (event.shiftKey ? controls[0] : controls.at(-1))) {
          event.preventDefault();
          target?.focus();
        }
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}
      ref={ref}
    >{children}</dialog>,
    document.body,
  );
}

export function Modal({ children, icon, onClose, panelClassName = "max-w-lg", subtitle, title }: {
  children: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  panelClassName?: string;
  subtitle: string;
  title: string;
}) {
  const id = useId();
  return (
    <ModalSurface className={`ui-panel w-[calc(100%-2rem)] p-5 sm:p-6 ${panelClassName}`} labelledBy={`${id}-title`} describedBy={`${id}-help`} onClose={onClose}>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? <span aria-hidden className="mt-1 shrink-0 text-accent">{icon}</span> : null}
          <div className="min-w-0">
            <h2 className="text-lg font-semibold" id={`${id}-title`}>{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted" id={`${id}-help`}>{subtitle}</p>
          </div>
        </div>
        <button aria-label="Close" className="ui-icon-btn shrink-0" onClick={onClose} type="button"><X aria-hidden size={18} /></button>
      </div>
      {children}
    </ModalSurface>
  );
}
