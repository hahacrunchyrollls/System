"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createReservationAction,
  markReturnedAction,
  rescheduleReservationAction,
} from "@/app/actions/rental";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import {
  EMPTY_FORM_STATE,
  type Equipment,
  type FormState,
  type ReservationRow,
} from "@/lib/types";
import { formatDate, statusLabel, statusTone } from "@/lib/utils";

type Customer = {
  customer_id: number;
  customer_name: string;
  customer_type: string;
};

type Operator = {
  employee_id: number;
  name: string;
  qualification: string;
  availability_status: string;
};

type Tab = "reservations" | "equipment";

export function RentalManager({
  equipment,
  reservations,
  customers,
  operators,
  editable,
}: {
  equipment: Equipment[];
  reservations: ReservationRow[];
  customers: Customer[];
  operators: Operator[];
  editable: boolean;
}) {
  const [tab, setTab] = useState<Tab>("reservations");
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
              onClick={() => setTab("reservations")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "reservations"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Reservations
              <span className="ml-1.5 text-[10px] text-stone-400">
                {reservations.length}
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
              Equipment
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
              New reservation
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

        {tab === "reservations" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Reservation</th>
                  <th className="th">Customer</th>
                  <th className="th">Equipment</th>
                  <th className="th">Rental period</th>
                  <th className="th">Operator</th>
                  <th className="th">Status</th>
                  {editable ? <th className="th">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {reservations.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 7 : 6}
                    message="No reservations recorded."
                  />
                ) : (
                  reservations.map((reservation) => (
                    <tr key={reservation.reservation_id} className="hover:bg-stone-50/60">
                      <td className="td font-mono text-xs font-semibold">
                        {reservation.reservation_code}
                      </td>
                      <td className="td">{reservation.customer_name}</td>
                      <td className="td text-xs">
                        <p className="font-mono font-semibold">
                          {reservation.equipment_code}
                        </p>
                        <p className="text-stone-500">{reservation.equipment_type}</p>
                      </td>
                      <td className="td whitespace-nowrap text-xs">
                        {formatDate(reservation.start_date)} —{" "}
                        {formatDate(reservation.end_date)}
                      </td>
                      <td className="td text-xs">
                        {reservation.operator_name ?? "—"}
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(reservation.status)} dot>
                          {statusLabel(reservation.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td">
                          <ReservationActions
                            reservation={reservation}
                            onResult={onResult}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))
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
                    <td className="td max-w-[260px] text-xs text-stone-500">
                      {unit.remarks || "—"}
                    </td>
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
                  New rental reservation
                </h2>
                <p className="text-xs text-stone-500">
                  Maintenance and inspection-pending units are blocked.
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
            <ReservationForm
              equipment={equipment}
              customers={customers}
              operators={operators}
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

function ReservationForm({
  equipment,
  customers,
  operators,
  onCancel,
  onSuccess,
}: {
  equipment: Equipment[];
  customers: Customer[];
  operators: Operator[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createReservationAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) =>
    onSuccess(message ?? "Reservation confirmed."),
  );

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="customerId" className="label">
          Customer *
        </label>
        <select id="customerId" name="customerId" className="input" defaultValue="">
          <option value="" disabled>
            Select a customer
          </option>
          {customers.map((customer) => (
            <option key={customer.customer_id} value={customer.customer_id}>
              {customer.customer_name} ({customer.customer_type})
            </option>
          ))}
        </select>
        {state.errors?.customerId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.customerId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="equipmentId" className="label">
          Equipment unit *
        </label>
        <select id="equipmentId" name="equipmentId" className="input" defaultValue="">
          <option value="" disabled>
            Select equipment
          </option>
          {equipment.map((unit) => (
            <option
              key={unit.equipment_id}
              value={unit.equipment_id}
              disabled={["under_maintenance", "awaiting_inspection", "unavailable"].includes(
                unit.availability_status,
              )}
            >
              {unit.equipment_code} — {unit.equipment_type} (
              {statusLabel(unit.availability_status)})
            </option>
          ))}
        </select>
        {state.errors?.equipmentId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.equipmentId}</p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startDate" className="label">
            Rental start *
          </label>
          <input id="startDate" name="startDate" type="date" className="input" />
          {state.errors?.startDate ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.startDate}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="endDate" className="label">
            Rental end *
          </label>
          <input id="endDate" name="endDate" type="date" className="input" />
          {state.errors?.endDate ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.endDate}</p>
          ) : null}
        </div>
      </div>
      <div>
        <label htmlFor="operatorId" className="label">
          Operator (optional)
        </label>
        <select id="operatorId" name="operatorId" className="input" defaultValue="">
          <option value="">No operator assigned</option>
          {operators.map((operator) => (
            <option key={operator.employee_id} value={operator.employee_id}>
              {operator.name} — {operator.qualification}
            </option>
          ))}
        </select>
        {state.errors?.operatorId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.operatorId}</p>
        ) : null}
        <p className="mt-1 text-[11px] text-stone-400">
          Only qualified operators with available status are listed. Assignment
          is re-checked by the server when the reservation is saved.
        </p>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Confirming…">Confirm reservation</SubmitButton>
      </div>
    </form>
  );
}

function ReservationActions({
  reservation,
  onResult,
}: {
  reservation: ReservationRow;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [returnState, returnAction] = useActionState<FormState, FormData>(
    markReturnedAction,
    EMPTY_FORM_STATE,
  );
  const [rescheduleState, rescheduleAction] = useActionState<FormState, FormData>(
    rescheduleReservationAction,
    EMPTY_FORM_STATE,
  );

  useResultFeedback(returnState, onResult);
  useResultFeedback(rescheduleState, onResult);

  const closed =
    reservation.status === "returned" || reservation.status === "rescheduled";

  if (closed) {
    return <span className="text-[11px] text-stone-400">Closed</span>;
  }

  return (
    <div className="flex items-center gap-1">
      <form action={returnAction}>
        <input
          type="hidden"
          name="reservationId"
          value={reservation.reservation_id}
        />
        <SubmitButton
          className="btn btn-secondary btn-xs"
          pendingText="…"
        >
          Mark returned
        </SubmitButton>
      </form>
      <form action={rescheduleAction}>
        <input
          type="hidden"
          name="reservationId"
          value={reservation.reservation_id}
        />
        <SubmitButton
          className="btn btn-ghost btn-xs text-amber-700 hover:bg-amber-50"
          pendingText="…"
        >
          Reschedule
        </SubmitButton>
      </form>
    </div>
  );
}
