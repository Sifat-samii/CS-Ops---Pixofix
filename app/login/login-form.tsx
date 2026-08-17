"use client";

import { useActionState } from "react";

import { loginAction, type LoginActionState } from "./actions";

const initialState: LoginActionState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState);

  return (
    <form action={action} className="space-y-4" noValidate>
      <div>
        <label className="mb-1.5 block text-[13px] font-medium" htmlFor="employee-id">
          Employee ID
        </label>
        <input
          aria-describedby={
            state.fields?.employeeId ? "employee-id-error" : undefined
          }
          aria-invalid={Boolean(state.fields?.employeeId)}
          autoComplete="username"
          className="ui-field w-full px-3 py-2.5 text-base disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          id="employee-id"
          inputMode="numeric"
          name="employeeId"
          required
          type="text"
        />
        {state.fields?.employeeId ? (
          <p className="mt-2 text-sm text-danger" id="employee-id-error">
            {state.fields.employeeId[0]}
          </p>
        ) : null}
      </div>

      <div>
        <label className="mb-1.5 block text-[13px] font-medium" htmlFor="password">
          Password
        </label>
        <input
          aria-describedby={state.fields?.password ? "password-error" : undefined}
          aria-invalid={Boolean(state.fields?.password)}
          autoComplete="current-password"
          className="ui-field w-full px-3 py-2.5 text-base disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          id="password"
          name="password"
          required
          type="password"
        />
        {state.fields?.password ? (
          <p className="mt-2 text-sm text-danger" id="password-error">
            {state.fields.password[0]}
          </p>
        ) : null}
      </div>

      <button
        className="ui-btn ui-btn-primary mt-1 h-10 w-full"
        disabled={pending}
        type="submit"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>

      <div aria-live="polite" className="min-h-6">
        {state.message ? (
          <p className="text-sm text-danger" role="alert">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
