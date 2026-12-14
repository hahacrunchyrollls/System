"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import {
  createMaterialAction,
  deleteMaterialAction,
  updateMaterialAction,
} from "@/app/actions/inventory";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, EmptyRow } from "@/components/ui";
import { useResultFeedback, useSuccessFeedback } from "@/components/useActionFeedback";
import {
  EMPTY_FORM_STATE,
  type FormState,
  type Location,
  type Material,
} from "@/lib/types";
import { formatQty, statusLabel, statusTone } from "@/lib/utils";

type Notice = { tone: "green" | "red"; text: string };

function NoticeBanner({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <div
      className={`animate-pop mb-4 flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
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
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] text-red-600">{message}</p>;
}

export function InventoryManager({
  materials,
  locations,
  editable,
}: {
  materials: Material[];
  locations: Location[];
  editable: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [notice, setNotice] = useState<Notice | null>(null);
  // The delete state lives here, not in the row button: a delete removes the
  // row from the list, which unmounts the button before its effect could show
  // the result.
  const [deleteState, deleteAction] = useActionState<FormState, FormData>(
    deleteMaterialAction,
    EMPTY_FORM_STATE,
  );
  useResultFeedback(deleteState, (ok, text) =>
    setNotice({ tone: ok ? "green" : "red", text }),
  );
  const [modal, setModal] = useState<
    null | { mode: "create" } | { mode: "edit"; material: Material }
  >(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(materials.map((m) => m.category).filter(Boolean)),
      ).sort(),
    [materials],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (!q) return true;
      return (
        m.item_code.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.facility_name.toLowerCase().includes(q) ||
        m.storage_area.toLowerCase().includes(q)
      );
    });
  }, [materials, query, category]);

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
              placeholder="Search item code, description or location…"
              className="input pl-9"
              aria-label="Search inventory"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="input w-auto"
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {editable ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setModal({ mode: "create" })}
            >
              <Icon name="plus" className="h-4 w-4" />
              Add material
            </button>
          ) : (
            <span className="rounded-md bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-500">
              Read-only role
            </span>
          )}
        </div>

        <div className="px-5 pt-4">
          <NoticeBanner notice={notice} />
        </div>

        <div className="table-wrap">
          <table className="w-full">
            <thead className="border-y border-stone-100 bg-stone-50/60">
              <tr>
                <th className="th">Item</th>
                <th className="th">Category</th>
                <th className="th">On hand</th>
                <th className="th">Reorder</th>
                <th className="th">Storage location</th>
                <th className="th">Status</th>
                {editable ? <th className="th text-right">Actions</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <EmptyRow
                  colSpan={editable ? 7 : 6}
                  message="No material records match your search."
                />
              ) : (
                filtered.map((material) => {
                  const lowStock =
                    material.status === "active" &&
                    material.quantity <= material.reorder_level;
                  return (
                    <tr key={material.material_id} className="hover:bg-stone-50/60">
                      <td className="td">
                        <p className="font-mono text-xs font-semibold text-stone-900">
                          {material.item_code}
                        </p>
                        <p className="text-xs text-stone-500">
                          {material.description}
                        </p>
                        <p className="mt-0.5 text-[10px] text-stone-400">
                          {material.kind === "product" ? "Finished good" : "Component"}
                          {material.kind === "product" &&
                          (material.design || material.color || material.size)
                            ? ` · ${[material.design, material.color, material.size, material.finish]
                                .filter(Boolean)
                                .join(" · ")}`
                            : ""}
                        </p>
                      </td>
                      <td className="td text-xs">{material.category || "—"}</td>
                      <td className="td whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            lowStock ? "text-amber-700" : "text-stone-800"
                          }`}
                        >
                          {formatQty(material.quantity, material.unit)}
                        </span>
                        <p className="mt-0.5 text-[10px] text-stone-400">
                          {formatQty(
                            Math.max(
                              0,
                              material.quantity - (material.reserved_quantity ?? 0),
                            ),
                            material.unit,
                          )}{" "}
                          available
                          {material.reserved_quantity
                            ? ` · ${formatQty(material.reserved_quantity, material.unit)} committed`
                            : ""}
                        </p>
                        {lowStock ? (
                          <span className="ml-2 inline-flex rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 uppercase">
                            Low
                          </span>
                        ) : null}
                      </td>
                      <td className="td text-xs text-stone-500">
                        {formatQty(material.reorder_level, material.unit)}
                      </td>
                      <td className="td text-xs">
                        <p className="font-medium text-stone-700">
                          {material.storage_area}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {material.facility_name} · {material.location_code}
                        </p>
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(material.status)} dot>
                          {statusLabel(material.status)}
                        </Badge>
                      </td>
                      {editable ? (
                        <td className="td text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Edit material"
                              onClick={() => setModal({ mode: "edit", material })}
                            >
                              <Icon name="edit" className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <DeleteMaterialButton
                              material={material}
                              action={deleteAction}
                            />
                          </div>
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
          Showing {filtered.length} of {materials.length} material records
        </div>
      </div>

      {modal ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-950/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-pop w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-stone-900">
                  {modal.mode === "create" ? "Add material record" : "Edit material record"}
                </h2>
                <p className="text-xs text-stone-500">
                  Item code, description, unit, location and quantity are required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="btn btn-ghost btn-xs"
                aria-label="Close dialog"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
            <MaterialForm
              key={modal.mode === "edit" ? modal.material.material_id : "create"}
              mode={modal.mode}
              material={modal.mode === "edit" ? modal.material : undefined}
              locations={locations}
              onCancel={() => setModal(null)}
              onSuccess={(message) => {
                setModal(null);
                setNotice({ tone: "green", text: message });
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function MaterialForm({
  mode,
  material,
  locations,
  onSuccess,
  onCancel,
}: {
  mode: "create" | "edit";
  material?: Material;
  locations: Location[];
  onSuccess: (message: string) => void;
  onCancel: () => void;
}) {
  const action = mode === "create" ? createMaterialAction : updateMaterialAction;
  const [state, formAction] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );

  useSuccessFeedback(state, (message) => onSuccess(message ?? "Saved."));

  return (
    <form action={formAction} className="space-y-4 p-5" noValidate>
      {mode === "edit" && material ? (
        <input type="hidden" name="materialId" value={material.material_id} />
      ) : null}

      {state.message && !state.ok ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>{state.message}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="itemCode" className="label">
            Item code *
          </label>
          <input
            id="itemCode"
            name="itemCode"
            defaultValue={material?.item_code ?? ""}
            placeholder="e.g. MAT-013"
            className="input"
          />
          <FieldError message={state.errors?.itemCode} />
        </div>
        <div>
          <label htmlFor="category" className="label">
            Category
          </label>
          <input
            id="category"
            name="category"
            defaultValue={material?.category ?? ""}
            placeholder="e.g. Upholstery"
            className="input"
          />
          <FieldError message={state.errors?.category} />
        </div>
      </div>

      <div>
        <label htmlFor="description" className="label">
          Item description *
        </label>
        <input
          id="description"
          name="description"
          defaultValue={material?.description ?? ""}
          placeholder="e.g. Linen Upholstery Fabric"
          className="input"
        />
        <FieldError message={state.errors?.description} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="unit" className="label">
            Unit of measure *
          </label>
          <input
            id="unit"
            name="unit"
            defaultValue={material?.unit ?? ""}
            placeholder="e.g. bag"
            className="input"
          />
          <FieldError message={state.errors?.unit} />
        </div>
        <div>
          <label htmlFor="quantity" className="label">
            Quantity on hand *
          </label>
          <input
            id="quantity"
            name="quantity"
            type="number"
            min={0}
            step="any"
            defaultValue={material?.quantity ?? 0}
            className="input"
          />
          <FieldError message={state.errors?.quantity} />
        </div>
        <div>
          <label htmlFor="reorderLevel" className="label">
            Reorder level
          </label>
          <input
            id="reorderLevel"
            name="reorderLevel"
            type="number"
            min={0}
            step="any"
            defaultValue={material?.reorder_level ?? 0}
            className="input"
          />
          <FieldError message={state.errors?.reorderLevel} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="locationId" className="label">
            Storage location *
          </label>
          <select
            id="locationId"
            name="locationId"
            className="input"
            defaultValue={material?.location_id ?? ""}
          >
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
          <FieldError message={state.errors?.locationId} />
        </div>
        {mode === "edit" ? (
          <div>
            <label htmlFor="status" className="label">
              Record status
            </label>
            <select
              id="status"
              name="status"
              className="input"
              defaultValue={material?.status ?? "active"}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
        <SubmitButton pendingText="Saving…">
          {mode === "create" ? "Save material" : "Save changes"}
        </SubmitButton>
      </div>
    </form>
  );
}

function DeleteMaterialButton({
  material,
  action,
}: {
  material: Material;
  action: (formData: FormData) => void;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          `Delete or deactivate ${material.item_code} — ${material.description}?`,
        );
        if (!confirmed) event.preventDefault();
      }}
    >
      <input type="hidden" name="materialId" value={material.material_id} />
      <button
        type="submit"
        className="btn btn-ghost btn-xs text-red-600 hover:bg-red-50 hover:text-red-700"
        title="Delete or deactivate material"
      >
        <Icon name="trash" className="h-3.5 w-3.5" />
        Delete
      </button>
    </form>
  );
}
