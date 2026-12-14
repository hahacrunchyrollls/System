"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { createPortal } from "react-dom";
import {
  createOrderAction,
  updateOrderStatusAction,
} from "@/app/actions/orders";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import {
  EMPTY_FORM_STATE,
  type FormState,
  type OrderLine,
  type OrderRow,
} from "@/lib/types";
import {
  formatDate,
  formatQty,
  isPastDate,
  statusLabel,
  statusTone,
} from "@/lib/utils";

type Customer = {
  customer_id: number;
  customer_name: string;
  customer_type: string;
};

type MaterialOption = {
  material_id: number;
  item_code: string;
  description: string;
  unit: string;
  quantity: number;
  status: string;
  design: string;
  color: string;
  size: string;
  finish: string;
  available: number;
};

const CHANNELS: Array<{ value: string; label: string }> = [
  { value: "showroom", label: "Showroom" },
  { value: "phone", label: "Telephone" },
  { value: "social", label: "Social media" },
  { value: "corporate", label: "Corporate account" },
];

function variantLabel(product: MaterialOption): string {
  return [product.design, product.color, product.size, product.finish]
    .filter(Boolean)
    .join(" · ");
}

type Line = { key: number; materialId: string; quantity: string };

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "ready",
  "delivered",
  "cancelled",
];

export function OrdersManager({
  orders,
  lines,
  customers,
  materials,
  editable,
}: {
  orders: OrderRow[];
  lines: OrderLine[];
  customers: Customer[];
  materials: MaterialOption[];
  editable: boolean;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(
    null,
  );
  const [open, setOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const detail = orders.find((order) => order.order_id === detailId) ?? null;
  const detailLines = detail
    ? lines.filter((line) => line.order_id === detail.order_id)
    : [];

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.order_code.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter]);

  return (
    <>
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-5 py-4">
          <div className="relative min-w-[220px] flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search order code or customer…"
              className="input pl-9"
              aria-label="Search orders"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="input w-auto"
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen(true)}
            >
              <Icon name="plus" className="h-4 w-4" />
              New order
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
                <th className="th">Order</th>
                <th className="th">Customer</th>
                <th className="th">Ordered</th>
                <th className="th">Delivery</th>
                <th className="th">Lines</th>
                <th className="th">Status</th>
                {editable ? <th className="th">Update</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <EmptyRow
                  colSpan={editable ? 7 : 6}
                  message="No orders match the current filter."
                />
              ) : (
                filtered.map((order) => {
                  const late =
                    isPastDate(order.requested_delivery_date) &&
                    order.status !== "delivered" &&
                    order.status !== "cancelled";
                  return (
                    <tr
                      key={order.order_id}
                      onClick={() => setDetailId(order.order_id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setDetailId(order.order_id);
                        }
                      }}
                      tabIndex={0}
                      aria-label={`View details for ${order.order_code}`}
                      className="cursor-pointer transition-colors hover:bg-stone-50/60 focus:bg-stone-50/60 focus:outline-none"
                    >
                      <td className="td">
                        <span className="font-mono text-xs font-semibold text-brand-700">
                          {order.order_code}
                        </span>
                        <p className="max-w-[200px] truncate text-[11px] text-stone-400">
                          <span className="capitalize">{order.channel}</span>
                          {order.remarks ? ` · ${order.remarks}` : ""}
                        </p>
                      </td>
                      <td className="td">{order.customer_name}</td>
                      <td className="td whitespace-nowrap">
                        {formatDate(order.order_date)}
                      </td>
                      <td
                        className={`td whitespace-nowrap ${
                          late ? "font-semibold text-red-600" : ""
                        }`}
                      >
                        {formatDate(order.requested_delivery_date)}
                        {late ? (
                          <span className="ml-2 inline-flex rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700 uppercase">
                            Late
                          </span>
                        ) : null}
                      </td>
                      <td className="td text-xs text-stone-500">
                        {order.item_count} item{order.item_count === 1 ? "" : "s"}
                        <span className="block text-[11px] text-stone-400">
                          {formatQty(order.total_quantity)} total qty
                        </span>
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(order.status)} dot>
                          {statusLabel(order.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td
                          className="td"
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          <StatusForm
                            order={order}
                            onResult={(ok, text) =>
                              setNotice({ tone: ok ? "green" : "red", text })
                            }
                          />
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-stone-100 px-5 py-3 text-[11px] text-stone-400">
          Showing {filtered.length} of {orders.length} orders
        </div>
      </div>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 p-3 backdrop-blur-md sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex min-h-full items-end justify-center sm:items-center">
                <div className="animate-pop w-full max-w-2xl overflow-hidden rounded-3xl border border-white/70 bg-white shadow-[0_40px_100px_-30px_rgba(15,23,42,0.6)]">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50 via-white to-white px-6 py-5 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                  <Icon name="orders" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold tracking-tight text-slate-900">
                    New customer order
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select a customer, channel, delivery date and at least one product variant.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close dialog"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            <OrderForm
              customers={customers}
              materials={materials}
              onCancel={() => setOpen(false)}
              onSuccess={(message) => {
                setOpen(false);
                setNotice({ tone: "green", text: message });
              }}
            />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {detail ? (
        <OrderDetailCard
          order={detail}
          lines={detailLines}
          onClose={() => setDetailId(null)}
        />
      ) : null}
    </>
  );
}

function OrderDetailCard({
  order,
  lines,
  onClose,
}: {
  order: OrderRow;
  lines: OrderLine[];
  onClose: () => void;
}) {
  const money = new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const totalQty = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalAmount = lines.reduce(
    (sum, line) => sum + line.quantity * line.unit_price,
    0,
  );
  const late =
    isPastDate(order.requested_delivery_date) &&
    order.status !== "delivered" &&
    order.status !== "cancelled";

  const variantOf = (line: OrderLine) =>
    [line.design, line.color, line.size, line.finish].filter(Boolean).join(" · ");

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="animate-pop my-4 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-sm font-bold text-stone-900">
                {order.order_code}
              </h2>
              <Badge tone={statusTone(order.status)}>
                {statusLabel(order.status)}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              {order.customer_name}
              {order.customer_type ? ` · ${order.customer_type}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="btn btn-ghost btn-xs"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 px-5 py-4 sm:grid-cols-2">
          <div className="rounded-lg bg-stone-50 px-3 py-2">
            <p className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
              Channel
            </p>
            <p className="mt-0.5 text-sm font-medium text-stone-800 capitalize">
              {order.channel}
            </p>
          </div>
          <div className="rounded-lg bg-stone-50 px-3 py-2">
            <p className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
              Recorded by
            </p>
            <p className="mt-0.5 text-sm font-medium text-stone-800">
              {order.created_by_name ?? "—"}
            </p>
          </div>
          <div className="rounded-lg bg-stone-50 px-3 py-2">
            <p className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
              Ordered
            </p>
            <p className="mt-0.5 text-sm font-medium text-stone-800">
              {formatDate(order.order_date)}
            </p>
          </div>
          <div className="rounded-lg bg-stone-50 px-3 py-2">
            <p className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
              Requested delivery
            </p>
            <p
              className={`mt-0.5 text-sm font-medium ${
                late ? "text-red-600" : "text-stone-800"
              }`}
            >
              {formatDate(order.requested_delivery_date)}
              {late ? " · overdue" : ""}
            </p>
          </div>
        </div>

        {order.remarks ? (
          <p className="px-5 pb-3 text-xs text-stone-500">
            <span className="font-semibold text-stone-600">Remarks: </span>
            {order.remarks}
          </p>
        ) : null}

        <div className="table-wrap px-5">
          <table className="w-full">
            <thead className="border-y border-stone-100 bg-stone-50/60">
              <tr>
                <th className="th">Item</th>
                <th className="th hidden sm:table-cell">Variant</th>
                <th className="th">Qty</th>
                <th className="th hidden sm:table-cell">Unit price</th>
                <th className="th">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-stone-400">
                    No line items on this order.
                  </td>
                </tr>
              ) : (
                lines.map((line) => (
                  <tr key={`${line.order_id}-${line.material_id}`}>
                    <td className="td">
                      <p className="whitespace-nowrap text-xs font-semibold text-stone-800">
                        {line.item_code}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {line.description}
                      </p>
                    </td>
                    <td className="td hidden text-xs text-stone-600 sm:table-cell">
                      {variantOf(line) || "—"}
                    </td>
                    <td className="td whitespace-nowrap text-xs">
                      {formatQty(line.quantity, line.unit)}
                    </td>
                    <td className="td hidden whitespace-nowrap text-xs sm:table-cell">
                      {money.format(line.unit_price)}
                    </td>
                    <td className="td whitespace-nowrap text-xs font-semibold">
                      {money.format(line.quantity * line.unit_price)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-5 py-4">
          <p className="text-xs text-stone-500">
            {lines.length} line{lines.length === 1 ? "" : "s"} ·{" "}
            {formatQty(totalQty, lines[0]?.unit ?? "unit")} total quantity
          </p>
          <p className="text-sm font-bold text-stone-900">
            Total {money.format(totalAmount)}
          </p>
        </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function OrderForm({
  customers,
  materials,
  onSuccess,
  onCancel,
}: {
  customers: Customer[];
  materials: MaterialOption[];
  onSuccess: (message: string) => void;
  onCancel: () => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createOrderAction,
    EMPTY_FORM_STATE,
  );
  const [lines, setLines] = useState<Line[]>([
    { key: 1, materialId: "", quantity: "" },
  ]);
  const nextKey = useState(() => ({ value: 2 }))[0];

  useSuccessFeedback(state, (message) => onSuccess(message ?? "Order created."));

  const itemsJson = JSON.stringify(
    lines
      .filter((line) => line.materialId && Number(line.quantity) > 0)
      .map((line) => ({
        materialId: Number(line.materialId),
        quantity: Number(line.quantity),
      })),
  );

  const updateLine = (key: number, patch: Partial<Line>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const addLine = () => {
    setLines((current) => [
      ...current,
      { key: nextKey.value, materialId: "", quantity: "" },
    ]);
    nextKey.value += 1;
  };

  const removeLine = (key: number) => {
    setLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.key !== key),
    );
  };

  return (
    <form action={formAction} className="space-y-5 px-6 py-5" noValidate>
      {state.message && !state.ok ? (
        <div className="animate-pop flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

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
                {customer.customer_name} ({customer.customer_type})
              </option>
            ))}
          </select>
          {state.errors?.customerId ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.customerId}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="channel" className="label">
            Order channel *
          </label>
          <select id="channel" name="channel" className="input" defaultValue="showroom">
            {CHANNELS.map((channel) => (
              <option key={channel.value} value={channel.value}>
                {channel.label}
              </option>
            ))}
          </select>
          {state.errors?.channel ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.channel}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="deliveryDate" className="label">
            Requested delivery date *
          </label>
          <input
            id="deliveryDate"
            name="deliveryDate"
            type="date"
            className="input"
          />
          {state.errors?.deliveryDate ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.deliveryDate}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="remarks" className="label">
          Remarks
        </label>
        <input
          id="remarks"
          name="remarks"
          placeholder="e.g. Lobby seating for the hotel project"
          className="input"
        />
        {state.errors?.remarks ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.remarks}</p>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
              Product lines
            </p>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
              {lines.length}
            </span>
          </div>
          <button type="button" onClick={addLine} className="btn btn-secondary btn-xs">
            <Icon name="plus" className="h-3 w-3" />
            Add line
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          {lines.map((line, index) => {
            const selected = materials.find(
              (material) => material.material_id === Number(line.materialId),
            );
            const requested = Number(line.quantity);
            const exceedsStock =
              Boolean(selected) &&
              Number.isFinite(requested) &&
              requested > (selected?.available ?? 0);
            return (
              <div
                key={line.key}
                className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700">
                    {index + 1}
                  </span>
                  <div className="flex-1">
                    <select
                      value={line.materialId}
                      onChange={(event) =>
                        updateLine(line.key, { materialId: event.target.value })
                      }
                      className="input"
                      aria-label={`Product line ${index + 1}`}
                    >
                      <option value="">Select a product variant</option>
                      {materials.map((material) => (
                        <option
                          key={material.material_id}
                          value={material.material_id}
                        >
                          {material.item_code} — {material.description} ·{" "}
                          {variantLabel(material)} ({material.available} ready to
                          promise)
                        </option>
                      ))}
                    </select>
                    {selected ? (
                      <p className="mt-1 text-[10px] text-slate-500">
                        Variety: <span className="font-semibold">{variantLabel(selected)}</span>
                        {" · "}ATP:{" "}
                        <span className="font-semibold">{selected.available}</span>
                        {exceedsStock ? (
                          <span className="ml-1 font-semibold text-amber-700">
                            · exceeds available-to-promise, confirm after replenishment
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                  <div className="w-28">
                    <input
                      value={line.quantity}
                      onChange={(event) =>
                        updateLine(line.key, { quantity: event.target.value })
                      }
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Qty"
                      className="input"
                      aria-label={`Quantity for line ${index + 1}`}
                    />
                    {selected ? (
                      <p className="mt-1 text-center text-[10px] text-slate-400">
                        {selected.unit}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(line.key)}
                    className="mt-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    aria-label={`Remove line ${index + 1}`}
                  >
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
          {state.errors?.items ? (
            <p className="text-[11px] text-red-600">{state.errors.items}</p>
          ) : null}
        </div>
      </div>

      <input type="hidden" name="items" value={itemsJson} />

      <div className="flex flex-col-reverse items-stretch gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] text-slate-400">
          At least one product line with a quantity is required.
        </p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn btn-secondary">
            Cancel
          </button>
          <SubmitButton pendingText="Creating order…">Create order</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function StatusForm({
  order,
  onResult,
}: {
  order: OrderRow;
  onResult: (ok: boolean, message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    updateOrderStatusAction,
    EMPTY_FORM_STATE,
  );

  useResultFeedback(state, onResult);

  return (
    <form action={formAction} className="flex items-center gap-1.5">
      <input type="hidden" name="orderId" value={order.order_id} />
      <select
        name="status"
        defaultValue={order.status}
        className="input w-auto py-1.5 text-xs"
        aria-label={`Status for ${order.order_code}`}
      >
        {ORDER_STATUSES.map((status) => (
          <option key={status} value={status}>
            {statusLabel(status)}
          </option>
        ))}
      </select>
      <SubmitButton
        className="btn btn-secondary btn-xs"
        pendingText="…"
      >
        Save
      </SubmitButton>
    </form>
  );
}
