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
    message: "Your role is not authorized to record receiving or inspection data.",
  };
}

export async function createReceivingAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "receiving")) return denied();

  const supplierId = readId(formData, "supplierId", "Supplier");
  const materialId = readId(formData, "materialId", "Material");
  const quantity = readNumber(formData, "receivedQuantity", "Received quantity", {
    min: 0.0001,
  });
  const locationId = readId(formData, "locationId", "Storage location");
  const receivedDate = readText(formData, "receivedDate", "Received date");
  const poRaw = String(formData.get("poId") ?? "").trim();
  const poId = poRaw === "" ? null : Number(poRaw);

  const errors: Record<string, string> = {};
  if (supplierId.error) errors.supplierId = supplierId.error;
  if (materialId.error) errors.materialId = materialId.error;
  if (quantity.error) errors.receivedQuantity = quantity.error;
  if (locationId.error) errors.locationId = locationId.error;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate.value)) {
    errors.receivedDate = "Select a valid received date.";
  }
  if (poId !== null && (!Number.isInteger(poId) || poId < 1)) {
    errors.poId = "Select a valid purchase order.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [supplier] = await db<[{ supplier_id: number }?]>`
    select supplier_id from suppliers where supplier_id = ${supplierId.value}
  `;
  if (!supplier) {
    return { ok: false, message: "Select a valid supplier.", errors: { supplierId: "Invalid supplier." } };
  }

  const [material] = await db<[{ material_id: number; unit: string }?]>`
    select material_id, unit from materials where material_id = ${materialId.value}
  `;
  if (!material) {
    return { ok: false, message: "Select a valid material.", errors: { materialId: "Invalid material." } };
  }

  const [location] = await db<[{ location_id: number }?]>`
    select location_id from locations where location_id = ${locationId.value}
  `;
  if (!location) {
    return {
      ok: false,
      message: "Select a valid storage location.",
      errors: { locationId: "Invalid storage location." },
    };
  }

  if (poId !== null) {
    const [po] = await db<[{ po_id: number }?]>`
      select po_id from purchase_orders where po_id = ${poId}
    `;
    if (!po) {
      return {
        ok: false,
        message: "Select a valid purchase order.",
        errors: { poId: "Invalid purchase order." },
      };
    }
  }

  const [{ next }] = await db<[{ next: number }]>`
    select coalesce(max(receiving_id), 0) + 1 as next from receivings
  `;
  const receivingCode = `RCV-${3000 + next}`;

  await db`
    insert into receivings
      (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
    values (${receivingCode}, ${poId}, ${supplierId.value}, ${materialId.value},
            ${quantity.value}, ${material.unit}, ${locationId.value}, ${receivedDate.value}, 'received')
  `;

  revalidatePath("/receiving");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Receiving ${receivingCode} recorded. Open an inspection for it before treating the quantity as accepted stock.`,
  };
}

const RESULTS = ["accepted", "rejected", "for_review"];

export async function createInspectionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "receiving")) return denied();

  const receivingId = readId(formData, "receivingId", "Receiving record");
  const result = String(formData.get("result") ?? "");
  const remarks = readText(formData, "remarks", "Remarks", {
    required: false,
    max: 300,
  });

  const errors: Record<string, string> = {};
  if (receivingId.error) errors.receivingId = receivingId.error;
  if (!RESULTS.includes(result)) errors.result = "Select an inspection result.";
  if (remarks.error) errors.remarks = remarks.error;
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [receiving] = await db<
    [
      {
        receiving_id: number;
        receiving_code: string;
        material_id: number;
        received_quantity: number;
      }?,
    ]
  >`
    select r.receiving_id, r.receiving_code, r.material_id, r.received_quantity
    from receivings r where r.receiving_id = ${receivingId.value}
  `;
  if (!receiving) {
    return {
      ok: false,
      message: "Select a valid receiving record.",
      errors: { receivingId: "Invalid receiving record." },
    };
  }

  if (result === "accepted") {
    const [{ count: alreadyAccepted }] = await db<[{ count: number }]>`
      select count(*)::int as count from inspections
      where receiving_id = ${receivingId.value} and result = 'accepted'
    `;
    if (alreadyAccepted > 0) {
      return {
        ok: false,
        message:
          "This receiving record was already accepted. Accepted quantities are added to stock once.",
        errors: { receivingId: "Already accepted." },
      };
    }
  }

  await db.begin(async (tx) => {
    await tx`
      insert into inspections
        (receiving_id, inspector_id, result, remarks, inspection_date)
      values (${receivingId.value}, ${user.user_id}, ${result}, ${remarks.value}, current_date)
    `;

    if (result === "accepted") {
      await tx`
        update materials
        set quantity = quantity + ${receiving.received_quantity}, updated_at = now()
        where material_id = ${receiving.material_id}
      `;
    }
  });
  revalidatePath("/receiving");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");

  const outcome =
    result === "accepted"
      ? "Accepted — the received quantity was added to on-hand stock."
      : result === "rejected"
        ? "Rejected — stock was not updated."
        : "Marked for review — stock was not updated.";
  return {
    ok: true,
    message: `Inspection for ${receiving.receiving_code} recorded. ${outcome}`,
  };
}
