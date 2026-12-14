"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readText } from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Your role is not authorized to manage customer service records.",
  };
}

const COMPLAINT_STATUSES = ["open", "investigating", "resolved", "closed"];
const REPLACEMENT_STATUSES = ["pending_verification", "verified", "replaced"];

export async function createComplaintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "service")) return denied();

  const customerId = readId(formData, "customerId", "Customer");
  const complaintType = readText(formData, "complaintType", "Complaint type", {
    max: 80,
  });
  const details = readText(formData, "details", "Details", { max: 500 });
  const orderRaw = String(formData.get("orderId") ?? "").trim();
  const orderId = orderRaw === "" ? null : Number(orderRaw);

  const errors: Record<string, string> = {};
  if (customerId.error) errors.customerId = customerId.error;
  if (complaintType.error) errors.complaintType = complaintType.error;
  if (details.error) errors.details = details.error;
  if (orderId !== null && (!Number.isInteger(orderId) || orderId < 1)) {
    errors.orderId = "Select a valid order or leave the field blank.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const customer = db
    .prepare("SELECT customer_id FROM customers WHERE customer_id = ?")
    .get(customerId.value);
  if (!customer) {
    return { ok: false, message: "Select a valid customer.", errors: { customerId: "Invalid customer." } };
  }

  if (orderId !== null) {
    const order = db
      .prepare("SELECT order_id FROM orders WHERE order_id = ?")
      .get(orderId);
    if (!order) {
      return { ok: false, message: "Select a valid order.", errors: { orderId: "Invalid order." } };
    }
  }

  db.prepare(
    `INSERT INTO complaints (customer_id, order_id, complaint_type, details, status)
     VALUES (?, ?, ?, ?, 'open')`,
  ).run(customerId.value, orderId, complaintType.value, details.value);

  revalidatePath("/service");
  revalidatePath("/dashboard");
  return { ok: true, message: "Customer complaint was recorded." };
}

export async function updateComplaintStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "service")) return denied();

  const complaintId = readId(formData, "complaintId", "Complaint");
  const status = String(formData.get("status") ?? "");
  if (complaintId.error) return { ok: false, message: complaintId.error };
  if (!COMPLAINT_STATUSES.includes(status)) {
    return { ok: false, message: "Select a valid complaint status." };
  }

  const db = getDb();
  const result = db
    .prepare("UPDATE complaints SET status = ? WHERE complaint_id = ?")
    .run(status, complaintId.value);
  if (result.changes === 0) {
    return { ok: false, message: "That complaint no longer exists." };
  }

  revalidatePath("/service");
  revalidatePath("/dashboard");
  return { ok: true, message: "Complaint status updated." };
}

export async function createReplacementRequestAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "service")) return denied();

  const orderId = readId(formData, "orderId", "Related order");
  const reason = readText(formData, "reason", "Reason", { max: 300 });
  const complaintRaw = String(formData.get("complaintId") ?? "").trim();
  const complaintId = complaintRaw === "" ? null : Number(complaintRaw);

  const errors: Record<string, string> = {};
  if (orderId.error) errors.orderId = orderId.error;
  if (reason.error) errors.reason = reason.error;
  if (complaintId !== null && (!Number.isInteger(complaintId) || complaintId < 1)) {
    errors.complaintId = "Select a valid complaint or leave the field blank.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const order = db
    .prepare("SELECT order_code FROM orders WHERE order_id = ?")
    .get(orderId.value) as { order_code: string } | undefined;
  if (!order) {
    return {
      ok: false,
      message: "A replacement request must reference an existing order.",
      errors: { orderId: "Invalid related order." },
    };
  }

  if (complaintId !== null) {
    const complaint = db
      .prepare("SELECT complaint_id FROM complaints WHERE complaint_id = ?")
      .get(complaintId);
    if (!complaint) {
      return {
        ok: false,
        message: "Select a valid complaint.",
        errors: { complaintId: "Invalid complaint." },
      };
    }
  }

  db.prepare(
    `INSERT INTO replacement_requests (complaint_id, order_id, reason, status)
     VALUES (?, ?, ?, 'pending_verification')`,
  ).run(complaintId, orderId.value, reason.value);

  revalidatePath("/service");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Replacement request for ${order.order_code} was recorded and awaits verification.`,
  };
}

export async function updateReplacementStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "service")) return denied();

  const replacementId = readId(formData, "replacementId", "Replacement request");
  const status = String(formData.get("status") ?? "");
  if (replacementId.error) return { ok: false, message: replacementId.error };
  if (!REPLACEMENT_STATUSES.includes(status)) {
    return { ok: false, message: "Select a valid replacement status." };
  }

  const db = getDb();
  const result = db
    .prepare("UPDATE replacement_requests SET status = ? WHERE replacement_id = ?")
    .run(status, replacementId.value);
  if (result.changes === 0) {
    return { ok: false, message: "That replacement request no longer exists." };
  }

  revalidatePath("/service");
  revalidatePath("/dashboard");
  return { ok: true, message: "Replacement request status updated." };
}
