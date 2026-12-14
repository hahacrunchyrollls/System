"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createEmployeeAction,
  updateEmployeeAvailabilityAction,
} from "@/app/actions/employees";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type Employee, type FormState } from "@/lib/types";
import { statusLabel, statusTone } from "@/lib/utils";

export function EmployeesManager({
  employees,
  editable,
}: {
  employees: Employee[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-stone-800">Employee directory</h2>
            <p className="text-xs text-stone-500">
              Qualifications and assignment availability
            </p>
          </div>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen(true)}
            >
              <Icon name="plus" className="h-4 w-4" />
              Add employee
            </button>
          ) : (
            <span className="rounded-md bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-500">
              Read-only role
            </span>
          )}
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
                <th className="th">Employee</th>
                <th className="th">Qualification</th>
                <th className="th">Availability</th>
                {editable ? <th className="th">Update</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {employees.length === 0 ? (
                <EmptyRow
                  colSpan={editable ? 4 : 3}
                  message="No employee records yet."
                />
              ) : (
                employees.map((employee) => (
                  <tr key={employee.employee_id} className="hover:bg-stone-50/60">
                    <td className="td">
                      <p className="font-mono text-xs font-semibold">
                        {employee.employee_code}
                      </p>
                      <p className="text-xs text-stone-600">{employee.name}</p>
                    </td>
                    <td className="td text-xs">{employee.qualification}</td>
                    <td className="td">
                      <Badge tone={statusTone(employee.availability_status)} dot>
                        {statusLabel(employee.availability_status)}
                      </Badge>
                    </td>
                    {editable ? (
                      <td className="td">
                        <AvailabilityForm
                          employee={employee}
                          onResult={(ok, text) =>
                            setNotice({ tone: ok ? "green" : "red", text })
                          }
                        />
                      </td>
                    ) : null}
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
              <h2 className="text-sm font-bold text-stone-900">Add employee</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-ghost btn-xs"
                aria-label="Close dialog"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            <EmployeeForm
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

function EmployeeForm({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createEmployeeAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Employee added."));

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
          <label htmlFor="employeeCode" className="label">
            Employee code *
          </label>
          <input
            id="employeeCode"
            name="employeeCode"
            className="input"
            placeholder="e.g. EMP-007"
          />
          {state.errors?.employeeCode ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.employeeCode}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="availabilityStatus" className="label">
            Availability
          </label>
          <select
            id="availabilityStatus"
            name="availabilityStatus"
            className="input"
            defaultValue="available"
          >
            <option value="available">Available</option>
            <option value="on_leave">On leave</option>
          </select>
          {state.errors?.availabilityStatus ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.availabilityStatus}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="name" className="label">
          Full name *
        </label>
        <input id="name" name="name" className="input" placeholder="e.g. Juan Dela Cruz" />
        {state.errors?.name ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.name}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="qualification" className="label">
          Qualification *
        </label>
        <input
          id="qualification"
          name="qualification"
          className="input"
          placeholder="e.g. Heavy Equipment Operator"
        />
        {state.errors?.qualification ? (
          <p className="mt-1 text-[11px] text-red-600">
            {state.errors.qualification}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save employee</SubmitButton>
      </div>
    </form>
  );
}

function AvailabilityForm({
  employee,
  onResult,
}: {
  employee: Employee;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    updateEmployeeAvailabilityAction,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(state, onResult);

  return (
    <form action={formAction} className="flex items-center gap-1.5">
      <input type="hidden" name="employeeId" value={employee.employee_id} />
      <select
        name="availabilityStatus"
        defaultValue={employee.availability_status}
        className="input w-auto py-1.5 text-xs"
        aria-label={`Availability for ${employee.name}`}
      >
        <option value="available">Available</option>
        <option value="on_leave">On leave</option>
      </select>
      <SubmitButton className="btn btn-secondary btn-xs" pendingText="…">
        Save
      </SubmitButton>
    </form>
  );
}
