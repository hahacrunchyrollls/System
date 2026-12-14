"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createFinanceEntryAction,
  setFinanceEntryStatusAction,
  updateFinanceEntryAction,
} from "@/app/actions/finance";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export type FinanceEntry = {
  entry_id: number;
  entry_date: string | Date;
  entry_type: string;
  category: string;
  description: string;
  amount: number;
  status: string;
  recorded_by: string | null;
};

type Notice = { tone: "green" | "red"; text: string };

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function FinanceLedger({
  entries,
  editable,
}: {
  entries: FinanceEntry[];
  editable: boolean;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [form, setForm] = useState<
    null | { mode: "create" } | { mode: "edit"; entry: FinanceEntry }
  >(null);
  const [statusState, statusAction] = useActionState<FormState, FormData>(
    setFinanceEntryStatusAction,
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

  return (
    <div className="mt-6 card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-bold text-stone-800">Finance ledger</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Manual income and expense entries. Voiding keeps the record and
            removes it from the totals.
          </p>
        </div>
        {editable ? (
          <button
            type="button"
            onClick={() => setForm({ mode: "create" })}
            className="btn btn-primary btn-xs"
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            New entry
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
              <th className="th">Date</th>
              <th className="th">Type</th>
              <th className="th">Description</th>
              <th className="th">Amount</th>
              <th className="th">Recorded by</th>
              <th className="th">Status</th>
              {editable ? <th className="th">Manage</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {entries.length === 0 ? (
              <EmptyRow
                colSpan={editable ? 7 : 6}
                message="No finance entries yet."
              />
            ) : (
              entries.map((entry) => (
                <tr key={entry.entry_id} className="hover:bg-stone-50/60">
                  <td className="td whitespace-nowrap">
                    {formatDate(entry.entry_date)}
                  </td>
                  <td className="td">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        entry.entry_type === "income"
                          ? "text-emerald-700"
                          : "text-red-600"
                      }`}
                    >
                      {entry.entry_type}
                    </span>
                  </td>
                  <td className="td">
                    <p className="text-sm text-stone-800">{entry.description}</p>
                    {entry.category ? (
                      <p className="text-[11px] text-stone-500">
                        {entry.category}
                      </p>
                    ) : null}
                  </td>
                  <td className="td whitespace-nowrap font-semibold">
                    <span
                      className={
                        entry.entry_type === "income"
                          ? "text-emerald-700"
                          : "text-red-600"
                      }
                    >
                      {entry.entry_type === "income" ? "+" : "−"}
                      {peso.format(entry.amount)}
                    </span>
                  </td>
                  <td className="td text-xs text-stone-500">
                    {entry.recorded_by ?? "—"}
                  </td>
                  <td className="td">
                    <Badge tone={entry.status === "posted" ? "green" : "slate"}>
                      {entry.status === "posted" ? "Posted" : "Void"}
                    </Badge>
                  </td>
                  {editable ? (
                    <td className="td">
                      <div className="flex items-center gap-1">
                        {entry.status === "posted" ? (
                          <button
                            type="button"
                            onClick={() => setForm({ mode: "edit", entry })}
                            className="btn btn-ghost btn-xs"
                          >
                            <Icon name="edit" className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        ) : null}
                        <form action={statusAction}>
                          <input
                            type="hidden"
                            name="entryId"
                            value={entry.entry_id}
                          />
                          <input
                            type="hidden"
                            name="status"
                            value={entry.status === "posted" ? "void" : "posted"}
                          />
                          <button
                            type="submit"
                            className="btn btn-ghost btn-xs text-red-600 hover:bg-red-50"
                          >
                            {entry.status === "posted" ? "Void" : "Restore"}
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

      {form ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="animate-pop mt-10 w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <h2 className="text-sm font-bold text-stone-800">
                {form.mode === "create" ? "New finance entry" : "Edit entry"}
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
            <EntryForm
              entry={form.mode === "edit" ? form.entry : undefined}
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

function EntryForm({
  entry,
  onDone,
  onCancel,
}: {
  entry?: FinanceEntry;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    entry ? updateFinanceEntryAction : createFinanceEntryAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onDone(message ?? "Saved."));

  const today = new Date().toISOString().slice(0, 10);
  const entryDate =
    typeof entry?.entry_date === "string"
      ? entry.entry_date.slice(0, 10)
      : today;

  return (
    <form action={formAction} className="space-y-4 px-5 py-5" noValidate>
      {entry ? <input type="hidden" name="entryId" value={entry.entry_id} /> : null}

      {state.message && !state.ok ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="entryDate" className="label">
            Date *
          </label>
          <input
            id="entryDate"
            name="entryDate"
            type="date"
            className="input"
            defaultValue={entryDate}
          />
          {state.errors?.entryDate ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.entryDate}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="entryType" className="label">
            Type *
          </label>
          <select
            id="entryType"
            name="entryType"
            className="input"
            defaultValue={entry?.entry_type ?? "expense"}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          {state.errors?.entryType ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.entryType}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className="label">
            Category
          </label>
          <input
            id="category"
            name="category"
            className="input"
            placeholder="e.g. Fleet fuel"
            defaultValue={entry?.category ?? ""}
          />
          {state.errors?.category ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.category}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="amount" className="label">
            Amount (PHP) *
          </label>
          <input
            id="amount"
            name="amount"
            type="number"
            min={0.01}
            step="0.01"
            className="input"
            defaultValue={entry?.amount ?? ""}
          />
          {state.errors?.amount ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.amount}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="description" className="label">
          Description *
        </label>
        <input
          id="description"
          name="description"
          className="input"
          placeholder="e.g. Diesel for delivery truck 02"
          defaultValue={entry?.description ?? ""}
        />
        {state.errors?.description ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.description}</p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton className="btn btn-primary">
          {entry ? "Save changes" : "Record entry"}
        </SubmitButton>
      </div>
    </form>
  );
}
