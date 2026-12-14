"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  clearEquipmentAction,
  completeMaintenanceAction,
  createMaintenanceAction,
} from "@/app/actions/maintenance";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import {
  EMPTY_FORM_STATE,
  type Equipment,
  type FormState,
} from "@/lib/types";
import { formatDate, isPastDate, statusLabel, statusTone, todayISO } from "@/lib/utils";

type MaintenanceRow = {
  maintenance_id: number;
  due_date: string | Date;
  work_date: string | Date | null;
  status: string;
  remarks: string;
  equipment_code: string;
  equipment_type: string;
  availability_status: string;
};

type Tab = "records" | "equipment";

export function MaintenanceManager({
  equipment,
  records,
  editable,
}: {
  equipment: Equipment[];
  records: MaintenanceRow[];
  editable: boolean;
}) {
  const [tab, setTab] = useState<Tab>("records");
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const onResult = (ok: boolean, text: string) =>
    setNotice({ tone: ok ? "green" : "red", text });

  return (
    <>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setTab("records")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "records"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Maintenance records
              <span className="ml-1.5 text-[10px] text-stone-400">
                {records.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("equipment")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "equipment"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Equipment condition
              <span className="ml-1.5 text-[10px] text-stone-400">
                {equipment.length}
              </span>
            </button>
          </div>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen(true)}
            >
              <Icon name="plus" className="h-4 w-4" />
              Schedule maintenance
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

        {tab === "records" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Equipment</th>
                  <th className="th">Due</th>
                  <th className="th">Status</th>
                  <th className="th">Remarks</th>
                  <th className="th">Work date</th>
                  {editable ? <th className="th">Action</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {records.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 6 : 5}
                    message="No maintenance records yet."
                  />
                ) : (
                  records.map((row) => {
                    const overdue =
                      row.status !== "completed" && isPastDate(row.due_date);
                    return (
                      <tr key={row.maintenance_id} className="hover:bg-stone-50/60">
                        <td className="td text-xs">
                          <p className="font-mono font-semibold">
                            {row.equipment_code}
                          </p>
                          <p className="text-stone-500">{row.equipment_type}</p>
                        </td>
                        <td
                          className={`td whitespace-nowrap ${
                            overdue ? "font-semibold text-red-600" : ""
                          }`}
                        >
                          {formatDate(row.due_date)}
                          {overdue ? (
                            <span className="ml-2 inline-flex rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700 uppercase">
                              Overdue
                            </span>
                          ) : null}
                        </td>
                        <td className="td">
                          <Badge tone={statusTone(row.status)} dot>
                            {statusLabel(row.status)}
                          </Badge>
                        </td>
                        <td className="td max-w-[260px] text-xs text-stone-500">
                          {row.remarks || "—"}
                        </td>
                        <td className="td whitespace-nowrap text-xs">
                          {row.work_date ? formatDate(row.work_date) : "—"}
                        </td>
                        {editable ? (
                          <td className="td">
                            {row.status === "completed" ? (
                              <span className="text-[11px] text-stone-400">
                                Completed
                              </span>
                            ) : (
                              <CompleteButton
                                maintenanceId={row.maintenance_id}
                                onResult={onResult}
                              />
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Equipment</th>
                  <th className="th">Type</th>
                  <th className="th">Condition</th>
                  <th className="th">Availability</th>
                  <th className="th">Remarks</th>
                  {editable ? <th className="th">Action</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {equipment.map((unit) => (
                  <tr key={unit.equipment_id} className="hover:bg-stone-50/60">
                    <td className="td font-mono text-xs font-semibold">
                      {unit.equipment_code}
                    </td>
                    <td className="td">{unit.equipment_type}</td>
                    <td className="td">
                      <Badge tone={statusTone(unit.condition_status)}>
                        {statusLabel(unit.condition_status)}
                      </Badge>
                    </td>
                    <td className="td">
                      <Badge tone={statusTone(unit.availability_status)} dot>
                        {statusLabel(unit.availability_status)}
                      </Badge>
                    </td>
                    <td className="td max-w-[240px] text-xs text-stone-500">
                      {unit.remarks || "—"}
                    </td>
                    {editable ? (
                      <td className="td">
                        <ClearButton
                          equipmentId={unit.equipment_id}
                          equipmentCode={unit.equipment_code}
                          status={unit.availability_status}
                          onResult={onResult}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
                <h2 className="text-sm font-bold text-stone-900">
                  Schedule preventive maintenance
                </h2>
                <p className="text-xs text-stone-500">
                  The selected unit will be marked under maintenance.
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
            <MaintenanceForm
              equipment={equipment}
              onCancel={() => setOpen(false)}
              onSuccess={(text) => {
                setOpen(false);
                onResult(true, text);
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function FormError({ state }: { state: FormState }) {
  if (!state.message || state.ok) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
      <span className="mt-px font-bold">!</span>
      <p>{state.message}</p>
    </div>
  );
}

function MaintenanceForm({
  equipment,
  onCancel,
  onSuccess,
}: {
  equipment: Equipment[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createMaintenanceAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Maintenance scheduled."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="equipmentId" className="label">
          Equipment unit *
        </label>
        <select id="equipmentId" name="equipmentId" className="input" defaultValue="">
          <option value="" disabled>
            Select equipment
          </option>
          {equipment.map((unit) => (
            <option key={unit.equipment_id} value={unit.equipment_id}>
              {unit.equipment_code} — {unit.equipment_type} (
              {statusLabel(unit.availability_status)})
            </option>
          ))}
        </select>
        {state.errors?.equipmentId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.equipmentId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="dueDate" className="label">
          Due date *
        </label>
        <input
          id="dueDate"
          name="dueDate"
          type="date"
          defaultValue={todayISO()}
          className="input"
        />
        {state.errors?.dueDate ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.dueDate}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="remarks" className="label">
          Remarks
        </label>
        <textarea
          id="remarks"
          name="remarks"
          rows={3}
          className="input resize-none"
          placeholder="e.g. Preventive maintenance — 250 hour service"
        />
        {state.errors?.remarks ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.remarks}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Scheduling…">Schedule maintenance</SubmitButton>
      </div>
    </form>
  );
}

function CompleteButton({
  maintenanceId,
  onResult,
}: {
  maintenanceId: number;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    completeMaintenanceAction,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(state, onResult);

  return (
    <form action={formAction}>
      <input type="hidden" name="maintenanceId" value={maintenanceId} />
      <SubmitButton className="btn btn-secondary btn-xs" pendingText="…">
        Mark completed
      </SubmitButton>
    </form>
  );
}

function ClearButton({
  equipmentId,
  equipmentCode,
  status,
  onResult,
}: {
  equipmentId: number;
  equipmentCode: string;
  status: string;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    clearEquipmentAction,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(state, onResult);

  if (status === "available") {
    return <span className="text-[11px] text-stone-400">Cleared</span>;
  }

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(`Clear ${equipmentCode} for rental after inspection?`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="equipmentId" value={equipmentId} />
      <SubmitButton className="btn btn-secondary btn-xs" pendingText="…">
        Clear for rental
      </SubmitButton>
    </form>
  );
}
