"use client";

import { useActionState, useState } from "react";
import type { ChangeEvent } from "react";
import { registerAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { ROLES } from "@/lib/roles";
import { EMPTY_FORM_STATE } from "@/lib/types";

const SELECTABLE_ROLES = ROLES.filter((role) => role.value !== "administrator");

type RegisterValues = {
  fullName: string;
  username: string;
  role: string;
  password: string;
  confirmPassword: string;
};

export function RegisterForm() {
  const [state, formAction] = useActionState(registerAction, EMPTY_FORM_STATE);
  const [values, setValues] = useState<RegisterValues>({
    fullName: "",
    username: "",
    role: "sales",
    password: "",
    confirmPassword: "",
  });

  const update =
    (field: keyof RegisterValues) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const next = event.target.value;
      setValues((current) => ({ ...current, [field]: next }));
    };

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div>
        <label htmlFor="fullName" className="field-label">
          Full name
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          placeholder="e.g. Juan Dela Cruz"
          className="field-input"
          value={values.fullName}
          onChange={update("fullName")}
        />
        {state.errors?.fullName ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.fullName}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="username" className="field-label">
            Username
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            placeholder="juandc"
            className="field-input"
            value={values.username}
            onChange={update("username")}
          />
          {state.errors?.username ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.username}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="role" className="field-label">
            Role
          </label>
          <select
            id="role"
            name="role"
            className="field-input"
            value={values.role}
            onChange={update("role")}
          >
            {SELECTABLE_ROLES.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
          {state.errors?.role ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.role}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 6 characters"
            className="field-input"
            value={values.password}
            onChange={update("password")}
          />
          {state.errors?.password ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.password}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="confirmPassword" className="field-label">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter password"
            className="field-input"
            value={values.confirmPassword}
            onChange={update("confirmPassword")}
          />
          {state.errors?.confirmPassword ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.confirmPassword}
            </p>
          ) : null}
        </div>
      </div>

      <SubmitButton className="auth-submit" pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
