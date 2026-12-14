"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import {
  createCustomerAction,
  setCustomerStatusAction,
  updateCustomerAction,
} from "@/app/actions/customers";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type Customer, type FormState } from "@/lib/types";

type Notice = { tone: "green" | "red"; text: string };

const TYPES = [
  ["individual", "Individual homeowner"],
  ["retailer", "Retailer"],
  ["corporate", "Corporate"],
  ["hotel", "Hotel / hospitality"],
  ["developer", "Condominium developer"],
  ["government", "Government"],
] as const;

export function CustomersManager({
  customers,
  editable,
}: {
  customers: Customer[];
  editable: boolean;
}) {
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [form, setForm] = useState<null | { mode: "create" } | { mode: "edit"; customer: Customer }>(null);
  const [statusState, statusAction] = useActionState<FormState, FormData>(
    setCustomerStatusAction,
    EMPTY_FORM_STATE,
  );

  useResultFeedback(statusState, (ok, text) =>
    setNotice({ tone: ok ? "green" : "red", text }),
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((customer) =>
      [customer.customer_name, customer.customer_type, customer.email, customer.contact_details]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [customers, query]);

  return (
    <div className="animate-rise">
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div className="relative w-full max-w-xs">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, type, e-mail…"
              className="input pl-9"
              aria-label="Search customers"
            />
          </div>
          {editable ? (
            <button
              type="button"
              onClick={() => setForm({ mode: "create" })}
              className="btn btn-primary btn-xs"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              New customer
            </button>
          ) : null}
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
                <th className="th">Customer</th>
                <th className="th">Type</th>
                <th className="th">Contact</th>
                <th className="th">Status</th>
                {editable ? <th className="th">Manage</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <EmptyRow
                  colSpan={editable ? 5 : 4}
                  message="No customers match the current search."
                />
              ) : (
                filtered.map((customer) => (
                  <tr key={customer.customer_id} className="hover:bg-stone-50/60">
                    <td className="td">
                      <p className="text-sm font-semibold text-stone-800">
                        {customer.customer_name}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {customer.address || "—"}
                      </p>
                    </td>
                    <td className="td capitalize">{customer.customer_type}</td>
                    <td className="td">
                      <p className="text-xs">{customer.email || "—"}</p>
                      <p className="text-[11px] text-stone-500">
                        {customer.contact_details || "—"}
                      </p>
                    </td>
                    <td className="td">
                      <Badge tone={customer.status === "active" ? "green" : "slate"}>
                        {customer.status === "active" ? "Active" : "Archived"}
                      </Badge>
                    </td>
                    {editable ? (
                      <td className="td">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setForm({ mode: "edit", customer })}
                            className="btn btn-ghost btn-xs"
                          >
                            <Icon name="edit" className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <form action={statusAction}>
                            <input
                              type="hidden"
                              name="customerId"
                              value={customer.customer_id}
                            />
                            <input
                              type="hidden"
                              name="status"
                              value={customer.status === "active" ? "inactive" : "active"}
                            />
                            <button
                              type="submit"
                              className="btn btn-ghost btn-xs text-red-600 hover:bg-red-50"
                            >
                              {customer.status === "active" ? "Archive" : "Restore"}
                            </button>
                          </form>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {form ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="animate-pop mt-10 w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <h2 className="text-sm font-bold text-stone-800">
                {form.mode === "create" ? "New customer" : "Edit customer"}
              </h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Close"
                className="btn btn-ghost btn-xs"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            <CustomerForm
              customer={form.mode === "edit" ? form.customer : undefined}
              onDone={(message) => {
                setNotice({ tone: "green", text: message });
                setForm(null);
              }}
              onCancel={() => setForm(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CustomerForm({
  customer,
  onDone,
  onCancel,
}: {
  customer?: Customer;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    customer ? updateCustomerAction : createCustomerAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onDone(message ?? "Saved."));

  return (
    <form action={formAction} className="space-y-4 px-5 py-5" noValidate>
      {customer ? (
        <input type="hidden" name="customerId" value={customer.customer_id} />
      ) : null}

      {state.message && !state.ok ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div>
        <label htmlFor="customerName" className="label">
          Customer name *
        </label>
        <input
          id="customerName"
          name="customerName"
          defaultValue={customer?.customer_name ?? ""}
          className="input"
          placeholder="e.g. Casa Manila Interiors"
        />
        {state.errors?.customerName ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.customerName}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="customerType" className="label">
            Type *
          </label>
          <select
            id="customerType"
            name="customerType"
            className="input"
            defaultValue={customer?.customer_type ?? "individual"}
          >
            {TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {state.errors?.customerType ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.customerType}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="contactDetails" className="label">
            Contact number
          </label>
          <input
            id="contactDetails"
            name="contactDetails"
            defaultValue={customer?.contact_details ?? ""}
            className="input"
            placeholder="e.g. (034) 433-1120"
          />
          {state.errors?.contactDetails ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.contactDetails}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="email" className="label">
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          defaultValue={customer?.email ?? ""}
          className="input"
          placeholder="e.g. buyer@example.ph"
        />
        {state.errors?.email ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.email}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="address" className="label">
          Address
        </label>
        <input
          id="address"
          name="address"
          defaultValue={customer?.address ?? ""}
          className="input"
          placeholder="e.g. Unit 4, Lacson St., Bacolod"
        />
        {state.errors?.address ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.address}</p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton className="btn btn-primary">
          {customer ? "Save changes" : "Add customer"}
        </SubmitButton>
      </div>
    </form>
  );
}
