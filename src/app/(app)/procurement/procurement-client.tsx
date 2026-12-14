"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createPurchaseOrderAction,
  createPurchaseRequestAction,
  createSupplierAction,
  updatePurchaseOrderStatusAction,
  updatePurchaseRequestStatusAction,
} from "@/app/actions/procurement";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/types";
import { formatDate, formatQty, statusLabel, statusTone } from "@/lib/utils";

type Supplier = {
  supplier_id: number;
  supplier_name: string;
  contact_details: string;
};

type RequestRow = {
  request_id: number;
  requested_quantity: number;
  reason: string;
  status: string;
  created_at: string | Date;
  item_code: string;
  description: string;
  unit: string;
  requested_by_name: string | null;
};

type PurchaseOrderRow = {
  po_id: number;
  po_code: string;
  order_date: string | Date;
  status: string;
  remarks: string;
  supplier_name: string;
  item_code: string | null;
  description: string | null;
};

type Material = {
  material_id: number;
  item_code: string;
  description: string;
  unit: string;
};

type Tab = "requests" | "orders" | "suppliers";
type ModalKind = "request" | "po" | "supplier" | null;

const REQUEST_STATUSES = ["pending", "approved", "ordered", "completed"];
const PO_STATUSES = ["draft", "approved", "ordered", "completed"];

export function ProcurementManager({
  suppliers,
  requests,
  purchaseOrders,
  materials,
  editable,
}: {
  suppliers: Supplier[];
  requests: RequestRow[];
  purchaseOrders: PurchaseOrderRow[];
  materials: Material[];
  editable: boolean;
}) {
  const [tab, setTab] = useState<Tab>("requests");
  const [modal, setModal] = useState<ModalKind>(null);
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const onResult = (ok: boolean, text: string) =>
    setNotice({ tone: ok ? "green" : "red", text });

  const tabs: Array<{ key: Tab; label: string; count: number }> = [
    { key: "requests", label: "Purchase requests", count: requests.length },
    { key: "orders", label: "Purchase orders", count: purchaseOrders.length },
    { key: "suppliers", label: "Suppliers", count: suppliers.length },
  ];

  return (
    <>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.key
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                {item.label}
                <span className="ml-1.5 text-[10px] text-stone-400">{item.count}</span>
              </button>
            ))}
          </div>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setModal(
                  tab === "requests"
                    ? "request"
                    : tab === "orders"
                      ? "po"
                      : "supplier",
                )
              }
            >
              <Icon name="plus" className="h-4 w-4" />
              {tab === "requests"
                ? "New request"
                : tab === "orders"
                  ? "New purchase order"
                  : "Add supplier"}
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

        {tab === "requests" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Material</th>
                  <th className="th">Quantity</th>
                  <th className="th">Reason</th>
                  <th className="th">Requested by</th>
                  <th className="th">Status</th>
                  {editable ? <th className="th">Update</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {requests.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 6 : 5}
                    message="No purchase requests recorded."
                  />
                ) : (
                  requests.map((request) => (
                    <tr key={request.request_id} className="hover:bg-stone-50/60">
                      <td className="td">
                        <p className="font-mono text-xs font-semibold">
                          {request.item_code}
                        </p>
                        <p className="text-xs text-stone-500">{request.description}</p>
                      </td>
                      <td className="td whitespace-nowrap font-medium">
                        {formatQty(request.requested_quantity, request.unit)}
                      </td>
                      <td className="td max-w-[220px] text-xs text-stone-500">
                        {request.reason || "—"}
                      </td>
                      <td className="td text-xs">
                        {request.requested_by_name ?? "—"}
                        <span className="block text-[11px] text-stone-400">
                          {formatDate(request.created_at)}
                        </span>
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(request.status)} dot>
                          {statusLabel(request.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td">
                          <InlineStatusForm
                            action={updatePurchaseRequestStatusAction}
                            idName="requestId"
                            idValue={request.request_id}
                            statuses={REQUEST_STATUSES}
                            current={request.status}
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
        ) : null}

        {tab === "orders" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Purchase order</th>
                  <th className="th">Supplier</th>
                  <th className="th">Linked request</th>
                  <th className="th">Order date</th>
                  <th className="th">Status</th>
                  {editable ? <th className="th">Update</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {purchaseOrders.length === 0 ? (
                  <EmptyRow
                    colSpan={editable ? 6 : 5}
                    message="No purchase orders recorded."
                  />
                ) : (
                  purchaseOrders.map((po) => (
                    <tr key={po.po_id} className="hover:bg-stone-50/60">
                      <td className="td">
                        <p className="font-mono text-xs font-semibold">{po.po_code}</p>
                        {po.remarks ? (
                          <p className="max-w-[200px] truncate text-[11px] text-stone-400">
                            {po.remarks}
                          </p>
                        ) : null}
                      </td>
                      <td className="td">{po.supplier_name}</td>
                      <td className="td text-xs">
                        {po.item_code ? (
                          <>
                            <p className="font-mono font-semibold">{po.item_code}</p>
                            <p className="text-stone-500">{po.description}</p>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="td whitespace-nowrap">{formatDate(po.order_date)}</td>
                      <td className="td">
                        <Badge tone={statusTone(po.status)} dot>
                          {statusLabel(po.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td">
                          <InlineStatusForm
                            action={updatePurchaseOrderStatusAction}
                            idName="poId"
                            idValue={po.po_id}
                            statuses={PO_STATUSES}
                            current={po.status}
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
        ) : null}

        {tab === "suppliers" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Supplier</th>
                  <th className="th">Contact details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {suppliers.length === 0 ? (
                  <EmptyRow colSpan={2} message="No suppliers recorded." />
                ) : (
                  suppliers.map((supplier) => (
                    <tr key={supplier.supplier_id} className="hover:bg-stone-50/60">
                      <td className="td font-medium">{supplier.supplier_name}</td>
                      <td className="td text-xs text-stone-500">
                        {supplier.contact_details || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : null}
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
                {modal === "supplier"
                  ? "Add supplier"
                  : modal === "request"
                    ? "New purchase request"
                    : "New purchase order"}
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
            {modal === "supplier" ? (
              <SupplierForm
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            ) : null}
            {modal === "request" ? (
              <RequestForm
                materials={materials}
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            ) : null}
            {modal === "po" ? (
              <PurchaseOrderForm
                suppliers={suppliers}
                requests={requests}
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            ) : null}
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

function SupplierForm({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createSupplierAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Supplier added."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="supplierName" className="label">
          Supplier name *
        </label>
        <input
          id="supplierName"
          name="supplierName"
          className="input"
          placeholder="e.g. Cebu Hardwood Traders"
        />
        {state.errors?.supplierName ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.supplierName}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="contactDetails" className="label">
          Contact details
        </label>
        <input
          id="contactDetails"
          name="contactDetails"
          className="input"
          placeholder="e.g. (034) 450-1188"
        />
        {state.errors?.contactDetails ? (
          <p className="mt-1 text-[11px] text-red-600">
            {state.errors.contactDetails}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save supplier</SubmitButton>
      </div>
    </form>
  );
}

function RequestForm({
  materials,
  onCancel,
  onSuccess,
}: {
  materials: Material[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createPurchaseRequestAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Request recorded."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="materialId" className="label">
          Material *
        </label>
        <select id="materialId" name="materialId" className="input" defaultValue="">
          <option value="" disabled>
            Select a material
          </option>
          {materials.map((material) => (
            <option key={material.material_id} value={material.material_id}>
              {material.item_code} — {material.description}
            </option>
          ))}
        </select>
        {state.errors?.materialId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.materialId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="requestedQuantity" className="label">
          Requested quantity *
        </label>
        <input
          id="requestedQuantity"
          name="requestedQuantity"
          type="number"
          min={0}
          step="any"
          className="input"
        />
        {state.errors?.requestedQuantity ? (
          <p className="mt-1 text-[11px] text-red-600">
            {state.errors.requestedQuantity}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor="reason" className="label">
          Reason *
        </label>
        <input
          id="reason"
          name="reason"
          className="input"
          placeholder="e.g. Below reorder level"
        />
        {state.errors?.reason ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.reason}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Record request</SubmitButton>
      </div>
    </form>
  );
}

function PurchaseOrderForm({
  suppliers,
  requests,
  onCancel,
  onSuccess,
}: {
  suppliers: Supplier[];
  requests: RequestRow[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createPurchaseOrderAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) =>
    onSuccess(message ?? "Purchase order created."),
  );

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="supplierId" className="label">
          Supplier *
        </label>
        <select id="supplierId" name="supplierId" className="input" defaultValue="">
          <option value="" disabled>
            Select a supplier
          </option>
          {suppliers.map((supplier) => (
            <option key={supplier.supplier_id} value={supplier.supplier_id}>
              {supplier.supplier_name}
            </option>
          ))}
        </select>
        {state.errors?.supplierId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.supplierId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="requestId" className="label">
          Linked purchase request *
        </label>
        <select id="requestId" name="requestId" className="input" defaultValue="">
          <option value="" disabled>
            Select a purchase request
          </option>
          {requests.map((request) => (
            <option key={request.request_id} value={request.request_id}>
              {request.item_code} — {request.description} (
              {formatQty(request.requested_quantity, request.unit)})
            </option>
          ))}
        </select>
        {state.errors?.requestId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.requestId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="remarks" className="label">
          Remarks
        </label>
        <input
          id="remarks"
          name="remarks"
          className="input"
          placeholder="e.g. Awaiting supplier confirmation"
        />
        {state.errors?.remarks ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.remarks}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Create purchase order</SubmitButton>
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
