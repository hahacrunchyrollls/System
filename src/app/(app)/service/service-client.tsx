"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createComplaintAction,
  createReplacementRequestAction,
  updateComplaintStatusAction,
  updateReplacementStatusAction,
} from "@/app/actions/service";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/types";
import { formatDate, statusLabel, statusTone } from "@/lib/utils";

type ComplaintRow = {
  complaint_id: number;
  complaint_type: string;
  details: string;
  status: string;
  created_at: string;
  customer_name: string;
  order_code: string | null;
};

type ReplacementRow = {
  replacement_id: number;
  reason: string;
  status: string;
  created_at: string;
  order_code: string;
  customer_name: string;
  complaint_type: string | null;
};

type Customer = {
  customer_id: number;
  customer_name: string;
  customer_type: string;
};

type OrderOption = {
  order_id: number;
  order_code: string;
  customer_name: string;
};

type Tab = "complaints" | "replacements";

const COMPLAINT_STATUSES = ["open", "investigating", "resolved", "closed"];
const REPLACEMENT_STATUSES = ["pending_verification", "verified", "replaced"];

export function ServiceManager({
  complaints,
  replacements,
  customers,
  orders,
  editable,
}: {
  complaints: ComplaintRow[];
  replacements: ReplacementRow[];
  customers: Customer[];
  orders: OrderOption[];
  editable: boolean;
}) {
  const [tab, setTab] = useState<Tab>("complaints");
  const [modal, setModal] = useState<null | "complaint" | "replacement">(null);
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
              onClick={() => setTab("complaints")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "complaints"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Complaints
              <span className="ml-1.5 text-[10px] text-stone-400">
                {complaints.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("replacements")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "replacements"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Replacement requests
              <span className="ml-1.5 text-[10px] text-stone-400">
                {replacements.length}
              </span>
            </button>
          </div>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setModal(tab === "complaints" ? "complaint" : "replacement")
              }
            >
              <Icon name="plus" className="h-4 w-4" />
              {tab === "complaints" ? "Record complaint" : "Replacement request"}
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

        {tab === "complaints" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Type</th>
                  <th className="th">Customer</th>
                  <th className="th">Related order</th>
                  <th className="th">Details</th>
                  <th className="th">Recorded</th>
                  <th className="th">Status</th>
                  {editable ? <th className="th">Update</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {complaints.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 7 : 6}
                    message="No complaints recorded."
                  />
                ) : (
                  complaints.map((complaint) => (
                    <tr key={complaint.complaint_id} className="hover:bg-stone-50/60">
                      <td className="td text-xs font-semibold">
                        {complaint.complaint_type}
                      </td>
                      <td className="td">{complaint.customer_name}</td>
                      <td className="td font-mono text-xs">
                        {complaint.order_code ?? "—"}
                      </td>
                      <td className="td max-w-[260px] text-xs text-stone-500">
                        {complaint.details}
                      </td>
                      <td className="td whitespace-nowrap text-xs">
                        {formatDate(complaint.created_at.slice(0, 10))}
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(complaint.status)} dot>
                          {statusLabel(complaint.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td">
                          <InlineStatusForm
                            action={updateComplaintStatusAction}
                            idName="complaintId"
                            idValue={complaint.complaint_id}
                            statuses={COMPLAINT_STATUSES}
                            current={complaint.status}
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
                  <th className="th">Order</th>
                  <th className="th">Customer</th>
                  <th className="th">Linked complaint</th>
                  <th className="th">Reason</th>
                  <th className="th">Recorded</th>
                  <th className="th">Status</th>
                  {editable ? <th className="th">Update</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {replacements.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 7 : 6}
                    message="No replacement requests recorded."
                  />
                ) : (
                  replacements.map((replacement) => (
                    <tr key={replacement.replacement_id} className="hover:bg-stone-50/60">
                      <td className="td font-mono text-xs font-semibold">
                        {replacement.order_code}
                      </td>
                      <td className="td">{replacement.customer_name}</td>
                      <td className="td text-xs text-stone-500">
                        {replacement.complaint_type ?? "—"}
                      </td>
                      <td className="td max-w-[260px] text-xs text-stone-500">
                        {replacement.reason}
                      </td>
                      <td className="td whitespace-nowrap text-xs">
                        {formatDate(replacement.created_at.slice(0, 10))}
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(replacement.status)} dot>
                          {statusLabel(replacement.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td">
                          <InlineStatusForm
                            action={updateReplacementStatusAction}
                            idName="replacementId"
                            idValue={replacement.replacement_id}
                            statuses={REPLACEMENT_STATUSES}
                            current={replacement.status}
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
        )}
      </div>

      {modal ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-950/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-pop w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <h2 className="text-sm font-bold text-stone-900">
                {modal === "complaint"
                  ? "Record customer complaint"
                  : "Create replacement request"}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="btn btn-ghost btn-xs"
                aria-label="Close dialog"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            {modal === "complaint" ? (
              <ComplaintForm
                customers={customers}
                orders={orders}
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            ) : (
              <ReplacementForm
                orders={orders}
                complaints={complaints}
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            )}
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

function ComplaintForm({
  customers,
  orders,
  onCancel,
  onSuccess,
}: {
  customers: Customer[];
  orders: OrderOption[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createComplaintAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Complaint recorded."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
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
                {customer.customer_name}
              </option>
            ))}
          </select>
          {state.errors?.customerId ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.customerId}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="complaintType" className="label">
            Complaint type *
          </label>
          <input
            id="complaintType"
            name="complaintType"
            className="input"
            placeholder="e.g. Delivery delay"
          />
          {state.errors?.complaintType ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.complaintType}
            </p>
          ) : null}
        </div>
      </div>
      <div>
        <label htmlFor="orderId" className="label">
          Related order (optional)
        </label>
        <select id="orderId" name="orderId" className="input" defaultValue="">
          <option value="">No related order</option>
          {orders.map((order) => (
            <option key={order.order_id} value={order.order_id}>
              {order.order_code} — {order.customer_name}
            </option>
          ))}
        </select>
        {state.errors?.orderId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.orderId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="details" className="label">
          Details *
        </label>
        <textarea
          id="details"
          name="details"
          rows={3}
          className="input resize-none"
          placeholder="Describe the concern and any related records…"
        />
        {state.errors?.details ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.details}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save complaint</SubmitButton>
      </div>
    </form>
  );
}

function ReplacementForm({
  orders,
  complaints,
  onCancel,
  onSuccess,
}: {
  orders: OrderOption[];
  complaints: ComplaintRow[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createReplacementRequestAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) =>
    onSuccess(message ?? "Replacement request recorded."),
  );

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="orderId" className="label">
          Related order *
        </label>
        <select id="orderId" name="orderId" className="input" defaultValue="">
          <option value="" disabled>
            Select an order
          </option>
          {orders.map((order) => (
            <option key={order.order_id} value={order.order_id}>
              {order.order_code} — {order.customer_name}
            </option>
          ))}
        </select>
        {state.errors?.orderId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.orderId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="complaintId" className="label">
          Linked complaint (optional)
        </label>
        <select id="complaintId" name="complaintId" className="input" defaultValue="">
          <option value="">No linked complaint</option>
          {complaints.map((complaint) => (
            <option key={complaint.complaint_id} value={complaint.complaint_id}>
              {complaint.complaint_type} — {complaint.customer_name}
            </option>
          ))}
        </select>
        {state.errors?.complaintId ? (
          <p className="mt-1 text-[11px] text-red-600">
            {state.errors.complaintId}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor="reason" className="label">
          Reason *
        </label>
        <textarea
          id="reason"
          name="reason"
          rows={3}
          className="input resize-none"
          placeholder="e.g. Damaged packaging on several wire rolls"
        />
        {state.errors?.reason ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.reason}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save request</SubmitButton>
      </div>
    </form>
  );
}

function InlineStatusForm({
  action,
  idName,
  idValue,
  statuses,
  current,
  onResult,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  idName: string;
  idValue: number;
  statuses: string[];
  current: string;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(state, onResult);

  return (
    <form action={formAction} className="flex items-center gap-1.5">
      <input type="hidden" name={idName} value={idValue} />
      <select
        name="status"
        defaultValue={current}
        className="input w-auto py-1.5 text-xs"
        aria-label="Update status"
      >
        {statuses.map((status) => (
          <option key={status} value={status}>
            {statusLabel(status)}
          </option>
        ))}
      </select>
      <SubmitButton className="btn btn-secondary btn-xs" pendingText="…">
        Save
      </SubmitButton>
    </form>
  );
}
