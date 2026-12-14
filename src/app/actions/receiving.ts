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
  const supplier = db
    .prepare("SELECT supplier_id FROM suppliers WHERE supplier_id = ?")
    .get(supplierId.value);
  if (!supplier) {
    return { ok: false, message: "Select a valid supplier.", errors: { supplierId: "Invalid supplier." } };
  }

  const material = db
    .prepare("SELECT material_id, unit FROM materials WHERE material_id = ?")
    .get(materialId.value) as { material_id: number; unit: string } | undefined;
  if (!material) {
    return { ok: false, message: "Select a valid material.", errors: { materialId: "Invalid material." } };
  }

  const location = db
    .prepare("SELECT location_id FROM locations WHERE location_id = ?")
    .get(locationId.value);
  if (!location) {
    return {
      ok: false,
      message: "Select a valid storage location.",
      errors: { locationId: "Invalid storage location." },
    };
  }

  if (poId !== null) {
    const po = db
      .prepare("SELECT po_id FROM purchase_orders WHERE po_id = ?")
      .get(poId);
    if (!po) {
      return {
        ok: false,
        message: "Select a valid purchase order.",
        errors: { poId: "Invalid purchase order." },
      };
    }
  }

  const nextId = (
    db.prepare("SELECT COALESCE(MAX(receiving_id), 0) + 1 AS next FROM receivings").get() as {
      next: number;
    }
  ).next;
  const receivingCode = `RCV-${3000 + nextId}`;

  db.prepare(
    `INSERT INTO receivings
       (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received')`,
  ).run(
    receivingCode,
    poId,
    supplierId.value,
    materialId.value,
    quantity.value,
    material.unit,
    locationId.value,
    receivedDate.value,
  );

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
  const receiving = db
    .prepare(
      `SELECT r.receiving_id, r.receiving_code, r.material_id, r.received_quantity
       FROM receivings r WHERE r.receiving_id = ?`,
    )
    .get(receivingId.value) as
    | {
        receiving_id: number;
        receiving_code: string;
        material_id: number;
        received_quantity: number;
      }
    | undefined;
  if (!receiving) {
    return {
      ok: false,
      message: "Select a valid receiving record.",
      errors: { receivingId: "Invalid receiving record." },
    };
  }

  if (result === "accepted") {
    const alreadyAccepted = db
      .prepare(
        "SELECT COUNT(*) AS count FROM inspections WHERE receiving_id = ? AND result = 'accepted'",
      )
      .get(receivingId.value) as { count: number };
    if (alreadyAccepted.count > 0) {
      return {
        ok: false,
        message:
          "This receiving record was already accepted. Accepted quantities are added to stock once.",
        errors: { receivingId: "Already accepted." },
      };
    }
  }

  const saveInspection = db.transaction(() => {
    db.prepare(
      `INSERT INTO inspections
         (receiving_id, inspector_id, result, remarks, inspection_date)
       VALUES (?, ?, ?, ?, date('now','localtime'))`,
    ).run(receivingId.value, user.user_id, result, remarks.value);

    if (result === "accepted") {
      db.prepare(
        "UPDATE materials SET quantity = quantity + ?, updated_at = datetime('now') WHERE material_id = ?",
      ).run(receiving.received_quantity, receiving.material_id);
    }
  });

  saveInspection();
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
