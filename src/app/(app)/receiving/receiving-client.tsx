"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import {
  createInspectionAction,
  createReceivingAction,
} from "@/app/actions/receiving";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useSuccessFeedback } from "@/components/useActionFeedback";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/types";
import { formatDate, formatQty, statusLabel, statusTone, todayISO } from "@/lib/utils";

type ReceivingRow = {
  receiving_id: number;
  receiving_code: string;
  received_quantity: number;
  unit: string;
  received_date: string | Date;
  status: string;
  supplier_name: string;
  item_code: string;
  description: string;
  facility_name: string;
  storage_area: string;
  po_code: string | null;
  inspection_count: number;
};

type InspectionRow = {
  inspection_id: number;
  result: string;
  remarks: string;
  inspection_date: string | Date;
  inspector_name: string | null;
  receiving_code: string;
  received_quantity: number;
  unit: string;
  item_code: string;
  description: string;
};

type Supplier = { supplier_id: number; supplier_name: string };
type Material = {
  material_id: number;
  item_code: string;
  description: string;
  unit: string;
};
type Location = {
  location_id: number;
  facility_name: string;
  storage_area: string;
  location_code: string;
};
type PurchaseOrder = { po_id: number; po_code: string };

type Tab = "receivings" | "inspections";

export function ReceivingManager({
  receivings,
  inspections,
  suppliers,
  materials,
  locations,
  purchaseOrders,
  editable,
}: {
  receivings: ReceivingRow[];
  inspections: InspectionRow[];
  suppliers: Supplier[];
  materials: Material[];
  locations: Location[];
  purchaseOrders: PurchaseOrder[];
  editable: boolean;
}) {
  const [tab, setTab] = useState<Tab>("receivings");
  const [modal, setModal] = useState<null | "receiving" | "inspection">(null);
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
              onClick={() => setTab("receivings")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "receivings"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Receiving records
              <span className="ml-1.5 text-[10px] text-stone-400">
                {receivings.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("inspections")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === "inspections"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Inspections
              <span className="ml-1.5 text-[10px] text-stone-400">
                {inspections.length}
              </span>
            </button>
          </div>
          {editable ? (
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setModal("inspection")}
              >
                <Icon name="plus" className="h-4 w-4" />
                Record inspection
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setModal("receiving")}
              >
                <Icon name="plus" className="h-4 w-4" />
                Record receiving
              </button>
            </div>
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

        {tab === "receivings" ? (
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-y border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Receiving</th>
                  <th className="th">Supplier</th>
                  <th className="th">Material</th>
                  <th className="th">Quantity</th>
                  <th className="th">Location</th>
                  <th className="th">Received</th>
                  <th className="th">Inspection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {receivings.length === 0 ? (
                  <EmptyRow colSpan={7} message="No receiving records yet." />
                ) : (
                  receivings.map((row) => (
                    <tr key={row.receiving_id} className="hover:bg-stone-50/60">
                      <td className="td">
                        <p className="font-mono text-xs font-semibold">
                          {row.receiving_code}
                        </p>
                        {row.po_code ? (
                          <p className="text-[11px] text-stone-400">
                            PO: {row.po_code}
                          </p>
                        ) : null}
                      </td>
                      <td className="td text-xs">{row.supplier_name}</td>
                      <td className="td text-xs">
                        <p className="font-mono font-semibold">{row.item_code}</p>
                        <p className="text-stone-500">{row.description}</p>
                      </td>
                      <td className="td whitespace-nowrap font-medium">
                        {formatQty(row.received_quantity, row.unit)}
                      </td>
                      <td className="td text-xs">
                        {row.storage_area}
                        <span className="block text-[11px] text-stone-400">
                          {row.facility_name}
                        </span>
                      </td>
                      <td className="td whitespace-nowrap">
                        {formatDate(row.received_date)}
                      </td>
                      <td className="td">
                        {row.inspection_count === 0 ? (
                          <Badge tone="amber" dot>
                            Pending
                          </Badge>
                        ) : (
                          <Badge tone="green" dot>
                            Inspected
                          </Badge>
                        )}
                      </td>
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
                  <th className="th">Receiving</th>
                  <th className="th">Material</th>
                  <th className="th">Quantity</th>
                  <th className="th">Result</th>
                  <th className="th">Remarks</th>
                  <th className="th">Inspector</th>
                  <th className="th">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {inspections.length === 0 ? (
                  <EmptyRow colSpan={7} message="No inspection records yet." />
                ) : (
                  inspections.map((row) => (
                    <tr key={row.inspection_id} className="hover:bg-stone-50/60">
                      <td className="td font-mono text-xs font-semibold">
                        {row.receiving_code}
                      </td>
                      <td className="td text-xs">
                        <p className="font-mono font-semibold">{row.item_code}</p>
                        <p className="text-stone-500">{row.description}</p>
                      </td>
                      <td className="td whitespace-nowrap">
                        {formatQty(row.received_quantity, row.unit)}
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(row.result)} dot>
                          {statusLabel(row.result)}
                        </Badge>
                      </td>
                      <td className="td max-w-[240px] text-xs text-stone-500">
                        {row.remarks || "—"}
                      </td>
                      <td className="td text-xs">{row.inspector_name ?? "—"}</td>
                      <td className="td whitespace-nowrap">
                        {formatDate(row.inspection_date)}
                      </td>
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
                {modal === "receiving"
                  ? "Record goods receiving"
                  : "Record quality inspection"}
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
            {modal === "receiving" ? (
              <ReceivingForm
                suppliers={suppliers}
                materials={materials}
                locations={locations}
                purchaseOrders={purchaseOrders}
                onCancel={() => setModal(null)}
                onSuccess={(text) => {
                  setModal(null);
                  onResult(true, text);
                }}
              />
            ) : (
              <InspectionForm
                receivings={receivings}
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

function ReceivingForm({
  suppliers,
  materials,
  locations,
  purchaseOrders,
  onCancel,
  onSuccess,
}: {
  suppliers: Supplier[];
  materials: Material[];
  locations: Location[];
  purchaseOrders: PurchaseOrder[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createReceivingAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Receiving recorded."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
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
          <label htmlFor="poId" className="label">
            Purchase order (optional)
          </label>
          <select id="poId" name="poId" className="input" defaultValue="">
            <option value="">No purchase order</option>
            {purchaseOrders.map((po) => (
              <option key={po.po_id} value={po.po_id}>
                {po.po_code}
              </option>
            ))}
          </select>
          {state.errors?.poId ? (
            <p className="mt-1 text-[11px] text-red-600">{state.errors.poId}</p>
          ) : null}
        </div>
      </div>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="receivedQuantity" className="label">
            Received quantity *
          </label>
          <input
            id="receivedQuantity"
            name="receivedQuantity"
            type="number"
            min={0}
            step="any"
            className="input"
          />
          {state.errors?.receivedQuantity ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.receivedQuantity}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="receivedDate" className="label">
            Received date *
          </label>
          <input
            id="receivedDate"
            name="receivedDate"
            type="date"
            defaultValue={todayISO()}
            className="input"
          />
          {state.errors?.receivedDate ? (
            <p className="mt-1 text-[11px] text-red-600">
              {state.errors.receivedDate}
            </p>
          ) : null}
        </div>
      </div>
      <div>
        <label htmlFor="locationId" className="label">
          Storage location *
        </label>
        <select id="locationId" name="locationId" className="input" defaultValue="">
          <option value="" disabled>
            Select a storage location
          </option>
          {locations.map((location) => (
            <option key={location.location_id} value={location.location_id}>
              {location.facility_name} — {location.storage_area} (
              {location.location_code})
            </option>
          ))}
        </select>
        {state.errors?.locationId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.locationId}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save receiving</SubmitButton>
      </div>
    </form>
  );
}

function InspectionForm({
  receivings,
  onCancel,
  onSuccess,
}: {
  receivings: ReceivingRow[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    createInspectionAction,
    EMPTY_FORM_STATE,
  );
  useSuccessFeedback(state, (message) => onSuccess(message ?? "Inspection recorded."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      <FormError state={state} />
      <div>
        <label htmlFor="receivingId" className="label">
          Receiving record *
        </label>
        <select id="receivingId" name="receivingId" className="input" defaultValue="">
          <option value="" disabled>
            Select a receiving record
          </option>
          {receivings.map((row) => (
            <option key={row.receiving_id} value={row.receiving_id}>
              {row.receiving_code} — {row.item_code} —{" "}
              {formatQty(row.received_quantity, row.unit)} ({row.supplier_name})
            </option>
          ))}
        </select>
        {state.errors?.receivingId ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.receivingId}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="result" className="label">
          Inspection result *
        </label>
        <select id="result" name="result" className="input" defaultValue="for_review">
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="for_review">For review</option>
        </select>
        {state.errors?.result ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.result}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="remarks" className="label">
          Remarks / findings
        </label>
        <textarea
          id="remarks"
          name="remarks"
          rows={3}
          className="input resize-none"
          placeholder="Quantity, physical condition, dimensions or supplier specification findings…"
        />
        {state.errors?.remarks ? (
          <p className="mt-1 text-[11px] text-red-600">{state.errors.remarks}</p>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">Save inspection</SubmitButton>
      </div>
    </form>
  );
}
