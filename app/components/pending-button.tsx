"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function PendingButton({
  "aria-current": ariaCurrent,
  children,
  pendingLabel,
  className,
  disabled,
  name,
  role,
  title,
  value,
}: {
  "aria-current"?: boolean | "true" | "false";
  children: ReactNode;
  pendingLabel: string;
  className?: string;
  disabled?: boolean;
  name?: string;
  role?: string;
  title?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      aria-current={ariaCurrent}
      className={className ?? "ui-btn ui-btn-primary px-3 py-2"}
      disabled={pending || disabled}
      name={name}
      role={role}
      title={title}
      type="submit"
      value={value}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
