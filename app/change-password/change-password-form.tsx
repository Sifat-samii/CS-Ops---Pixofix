"use client";

import { useActionState } from "react";

import type { PasswordChangeResult } from "../../lib/auth/password";
import { changePasswordAction } from "./actions";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<
    PasswordChangeResult | undefined,
    FormData
  >(changePasswordAction, undefined);

  return (
    <form action={action} className="mt-6 space-y-4" noValidate>
      <PasswordField
        autoComplete="current-password"
        disabled={pending}
        error={!state?.ok ? state?.fields?.currentPassword?.[0] : undefined}
        label="Current password"
        name="currentPassword"
      />
      <PasswordField
        autoComplete="new-password"
        disabled={pending}
        error={!state?.ok ? state?.fields?.newPassword?.[0] : undefined}
        hint="At least 8 characters, with uppercase, lowercase, and a number. Symbols are optional."
        label="New password"
        minLength={8}
        name="newPassword"
      />
      <PasswordField
        autoComplete="new-password"
        disabled={pending}
        error={!state?.ok ? state?.fields?.confirmPassword?.[0] : undefined}
        label="Confirm new password"
        minLength={8}
        name="confirmPassword"
      />
      <button
        className="ui-btn ui-btn-primary mt-1 h-10 w-full"
        disabled={pending}
        type="submit"
      >
        {pending ? "Updating password…" : "Update password"}
      </button>
      <div aria-live="polite" className="min-h-6">
        {state && !state.ok ? (
          <p className="text-sm text-danger" role="alert">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function PasswordField({
  autoComplete,
  disabled,
  error,
  hint,
  label,
  minLength,
  name,
}: {
  autoComplete: string;
  disabled: boolean;
  error?: string;
  hint?: string;
  label: string;
  minLength?: number;
  name: string;
}) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  return (
    <div>
      <label className="mb-1.5 block text-[13px] font-medium" htmlFor={name}>
        {label}
      </label>
      <input
        aria-describedby={
          [hint ? hintId : undefined, error ? errorId : undefined]
            .filter(Boolean)
            .join(" ") || undefined
        }
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        className="ui-field w-full px-3 py-2.5 text-base disabled:cursor-wait disabled:opacity-60"
        disabled={disabled}
        id={name}
        minLength={minLength}
        name={name}
        required
        type="password"
      />
      {hint ? (
        <p className="mt-1.5 text-[13px] text-muted" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-sm text-danger" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
