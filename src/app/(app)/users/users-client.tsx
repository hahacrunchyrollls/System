"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { createUserAction, toggleUserStatusAction } from "@/app/actions/users";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { ROLES } from "@/lib/roles";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/types";
import { formatDate, statusLabel, statusTone } from "@/lib/utils";

type UserRow = {
  user_id: number;
  full_name: string;
  username: string;
  role: string;
  status: string;
  created_at: string | Date;
  role_label: string;
};

export function UsersManager({ users }: { users: UserRow[] }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-stone-800">Accounts</h2>
            <p className="text-xs text-stone-500">
              Administrator-created accounts, role assignment and account status
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setOpen(true)}
          >
            <Icon name="plus" className="h-4 w-4" />
            Create account
          </button>
        </div>

        {notice ? (
          <div className="px-5 pt-4">
            <div
              className={`animate-pop flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                notice.tone === "green"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <span className="mt-px font-bold">
                {notice.tone === "green" ? "✓" : "!"}
              </span>
              <p>{notice.text}</p>
            </div>
          </div>
        ) : null}

        <div className="table-wrap">
          <table className="w-full">
            <thead className="border-y border-stone-100 bg-stone-50/60">
              <tr>
                <th className="th">User</th>
                <th className="th">Role</th>
                <th className="th">Created</th>
                <th className="th">Status</th>
                <th className="th">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.length === 0 ? (
                <EmptyRow colSpan={5} message="No operator accounts yet — create one above." />
              ) : (
                users.map((user) => (
                  <tr key={user.user_id} className="hover:bg-stone-50/60">
                    <td className="td">
                      <p className="text-xs font-semibold text-stone-900">
                        {user.full_name}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500">
                        @{user.username}
                      </p>
                    </td>
                    <td className="td text-xs">{user.role_label}</td>
                    <td className="td whitespace-nowrap text-xs text-stone-500">
                      {formatDate(user.created_at)}
                    </td>
                    <td className="td">
                      <Badge tone={statusTone(user.status)} dot>
                        {statusLabel(user.status)}
                      </Badge>
                    </td>
                    <td className="td">
                      <ToggleButton
                        user={user}
                        onResult={(ok, text) =>
                          setNotice({ tone: ok ? "green" : "red", text })
                        }
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-950/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-pop w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-stone-900">Create user account</h2>
                <p className="text-xs text-stone-500">
                  The role controls which modules the user can access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-ghost btn-xs"
                aria-label="Close dialog"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            <UserForm
              onCancel={() => setOpen(false)}
              onSuccess={(text) => {
                setOpen(false);
                setNotice({ tone: "green", text });
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function UserForm({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createUserAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "User created."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      {state.message && !state.ok ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="fullName" className="label">
            Full name *
          </label>
          <input id="fullName" name="fullName" className="input" />
          {state.errors?.fullName ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.fullName}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="username" className="label">
            Username *
          </label>
          <input id="username" name="username" className="input" />
          {state.errors?.username ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.username}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="label">
            Password *
          </label>
          <input
            id="password"
            name="password"
            type="password"
            className="input"
            placeholder="At least 6 characters"
          />
          {state.errors?.password ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.password}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="role" className="label">
            Role *
          </label>
          <select id="role" name="role" className="input" defaultValue="sales">
            {ROLES.map((role) => (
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

      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Creating…">Create account</SubmitButton>
      </div>
    </form>
  );
}

function ToggleButton({
  user,
  onResult,
}: {
  user: UserRow;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    toggleUserStatusAction,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(state, onResult);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const action = user.status === "active" ? "Deactivate" : "Activate";
        if (!window.confirm(`${action} the account @${user.username}?`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="userId" value={user.user_id} />
      <SubmitButton className="btn btn-secondary btn-xs" pendingText="…">
        {user.status === "active" ? "Deactivate" : "Activate"}
      </SubmitButton>
    </form>
  );
}
