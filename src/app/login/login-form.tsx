"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { loginAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { EMPTY_FORM_STATE } from "@/lib/types";

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, EMPTY_FORM_STATE);
  const [showReset, setShowReset] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.message ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div>
        <label htmlFor="username" className="field-label">
          Username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          placeholder="Enter your username"
          className="field-input"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          aria-invalid={Boolean(state.errors?.username)}
        />
        {state.errors?.username ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.username}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="password" className="field-label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          className="field-input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={Boolean(state.errors?.password)}
        />
        {state.errors?.password ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.password}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label
          htmlFor="remember"
          className="flex items-center gap-2 text-sm text-stone-600"
        >
          <input
            id="remember"
            name="remember"
            type="checkbox"
            className="h-4 w-4 rounded border-stone-300 accent-indigo-700"
          />
          Remember for 30 days
        </label>
        <button
          type="button"
          onClick={() => setShowReset((value) => !value)}
          className="text-sm font-medium text-indigo-700 hover:text-indigo-600"
        >
          Forgot password?
        </button>
      </div>

      {showReset ? (
        <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-800">
          Contact your system administrator to reset your password.
        </p>
      ) : null}

      <SubmitButton className="auth-submit" pendingText="Signing in…">
        Sign in
      </SubmitButton>

      <p className="text-center text-sm text-stone-500">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="font-semibold text-indigo-700 hover:text-indigo-600"
        >
          Sign up
        </Link>
      </p>
    </form>
  );
}
