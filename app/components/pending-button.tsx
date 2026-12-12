"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function PendingButton({
  "aria-current": ariaCurrent,
  "aria-describedby": ariaDescribedBy,
  children,
  pending: pendingOverride,
  pendingLabel,
  className,
  disabled,
  form,
  name,
  role,
  title,
  value,
}: {
  "aria-current"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  children: ReactNode;
  pending?: boolean;
  pendingLabel: string;
  className?: string;
  disabled?: boolean;
  form?: string;
  name?: string;
  role?: string;
  title?: string;
  value?: string;
}) {
  const { pending: formPending } = useFormStatus();
  const pending = pendingOverride ?? formPending;
  return (
    <button
      aria-current={ariaCurrent}
      aria-describedby={ariaDescribedBy}
      className={className ?? "ui-btn ui-btn-primary px-3 py-2"}
      disabled={pending || disabled}
      form={form}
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
