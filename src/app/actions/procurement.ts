"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readNumber, readText } from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Your role is not authorized to manage procurement records.",
  };
}

export async function createSupplierAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "procurement")) return denied();

  const name = readText(formData, "supplierName", "Supplier name", { max: 120 });
  const contact = readText(formData, "contactDetails", "Contact details", {
    required: false,
    max: 120,
  });

  const errors: Record<string, string> = {};
  if (name.error) errors.supplierName = name.error;
  if (contact.error) errors.contactDetails = contact.error;
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  await db`
    insert into suppliers (supplier_name, contact_details)
    values (${name.value}, ${contact.value})
  `;

  revalidatePath("/procurement");
  return { ok: true, message: `Supplier ${name.value} was added.` };
}

export async function createPurchaseRequestAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "procurement")) return denied();

  const materialId = readId(formData, "materialId", "Material");
  const quantity = readNumber(formData, "requestedQuantity", "Requested quantity", {
    min: 0.0001,
  });
  const reason = readText(formData, "reason", "Reason", { max: 200 });

  const errors: Record<string, string> = {};
  if (materialId.error) errors.materialId = materialId.error;
  if (quantity.error) errors.requestedQuantity = quantity.error;
  if (reason.error) errors.reason = reason.error;
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [material] = await db<[{ material_id: number }?]>`
    select material_id from materials where material_id = ${materialId.value}
  `;
  if (!material) {
    return {
      ok: false,
      message: "Select a valid material.",
      errors: { materialId: "Select a valid material." },
    };
  }

  await db`
    insert into purchase_requests
      (material_id, requested_quantity, reason, status, requested_by)
    values (${materialId.value}, ${quantity.value}, ${reason.value}, 'pending', ${user.user_id})
  `;

  revalidatePath("/procurement");
  return { ok: true, message: "Purchase request was recorded." };
}

const REQUEST_STATUSES = ["pending", "approved", "ordered", "completed"];

export async function updatePurchaseRequestStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "procurement")) return denied();

  const requestId = readId(formData, "requestId", "Request");
  const status = String(formData.get("status") ?? "");
  if (requestId.error) return { ok: false, message: requestId.error };
  if (!REQUEST_STATUSES.includes(status)) {
    return { ok: false, message: "Select a valid request status." };
  }

  const db = getDb();
  const updated = await db`
    update purchase_requests set status = ${status}
    where request_id = ${requestId.value}
  `;
  if (updated.count === 0) {
    return { ok: false, message: "That purchase request no longer exists." };
  }

  revalidatePath("/procurement");
  return { ok: true, message: "Purchase request status updated." };
}

export async function createPurchaseOrderAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "procurement")) return denied();

  const supplierId = readId(formData, "supplierId", "Supplier");
  const requestId = readId(formData, "requestId", "Purchase request");
  const remarks = readText(formData, "remarks", "Remarks", {
    required: false,
    max: 200,
  });

  const errors: Record<string, string> = {};
  if (supplierId.error) errors.supplierId = supplierId.error;
  if (requestId.error) errors.requestId = requestId.error;
  if (remarks.error) errors.remarks = remarks.error;
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [supplier] = await db<[{ supplier_id: number }?]>`
    select supplier_id from suppliers where supplier_id = ${supplierId.value}
  `;
  if (!supplier) {
    return {
      ok: false,
      message: "Select a valid supplier.",
      errors: { supplierId: "Select a valid supplier." },
    };
  }
  const [request] = await db<[{ request_id: number }?]>`
    select request_id from purchase_requests where request_id = ${requestId.value}
  `;
  if (!request) {
    return {
      ok: false,
      message: "Select a valid purchase request.",
      errors: { requestId: "Select a valid purchase request." },
    };
  }

  const [{ next }] = await db<[{ next: number }]>`
    select coalesce(max(po_id), 0) + 1 as next from purchase_orders
  `;
  const poCode = `PO-${2000 + next}`;

  await db`
    insert into purchase_orders
      (po_code, supplier_id, request_id, order_date, status, remarks)
    values (${poCode}, ${supplierId.value}, ${requestId.value}, current_date, 'draft', ${remarks.value})
  `;

  revalidatePath("/procurement");
  return { ok: true, message: `Purchase order ${poCode} was created as a draft.` };
}

const PO_STATUSES = ["draft", "approved", "ordered", "completed"];

export async function updatePurchaseOrderStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "procurement")) return denied();

  const poId = readId(formData, "poId", "Purchase order");
  const status = String(formData.get("status") ?? "");
  if (poId.error) return { ok: false, message: poId.error };
  if (!PO_STATUSES.includes(status)) {
    return { ok: false, message: "Select a valid purchase order status." };
  }

  const db = getDb();
  const updated = await db`
    update purchase_orders set status = ${status} where po_id = ${poId.value}
  `;
  if (updated.count === 0) {
    return { ok: false, message: "That purchase order no longer exists." };
  }

  revalidatePath("/procurement");
  return { ok: true, message: "Purchase order status updated." };
}
