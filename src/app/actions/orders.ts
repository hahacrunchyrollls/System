"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readText } from "@/lib/validation";

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "ready",
  "delivered",
  "cancelled",
];

export async function createOrderAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "orders")) {
    return {
      ok: false,
      message: "Your role is not authorized to create material orders.",
    };
  }

  const customerId = readId(formData, "customerId", "Customer");
  const deliveryDate = readText(formData, "deliveryDate", "Delivery date");
  const remarks = readText(formData, "remarks", "Remarks", {
    required: false,
    max: 300,
  });

  const errors: Record<string, string> = {};
  if (customerId.error) errors.customerId = customerId.error;
  if (deliveryDate.error) errors.deliveryDate = deliveryDate.error;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate.value)) {
    errors.deliveryDate = "Select a valid delivery date.";
  }
  if (remarks.error) errors.remarks = remarks.error;

  type Line = { materialId: number; quantity: number };
  let lines: Line[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("items") ?? "[]")) as unknown;
    if (!Array.isArray(parsed)) throw new Error("Invalid items");
    lines = parsed
      .map((line) => {
        const record = line as { materialId?: unknown; quantity?: unknown };
        return {
          materialId: Number(record.materialId),
          quantity: Number(record.quantity),
        };
      })
      .filter(
        (line) =>
          Number.isInteger(line.materialId) &&
          line.materialId > 0 &&
          Number.isFinite(line.quantity) &&
          line.quantity > 0,
      );
  } catch {
    lines = [];
  }

  if (lines.length === 0) {
    errors.items = "Add at least one material line with a quantity greater than zero.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const customer = db
    .prepare("SELECT customer_id FROM customers WHERE customer_id = ?")
    .get(customerId.value);
  if (!customer) {
    return {
      ok: false,
      message: "Please select a valid customer.",
      errors: { customerId: "Select a valid customer." },
    };
  }

  for (const line of lines) {
    const material = db
      .prepare("SELECT material_id FROM materials WHERE material_id = ?")
      .get(line.materialId);
    if (!material) {
      return {
        ok: false,
        message: "One of the selected materials no longer exists.",
        errors: { items: "Refresh the page and select the materials again." },
      };
    }
  }

  const nextId = (
    db
      .prepare("SELECT COALESCE(MAX(order_id), 0) + 1 AS next FROM orders")
      .get() as { next: number }
  ).next;
  const orderCode = `ORD-${1000 + nextId}`;

  const insertOrder = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO orders
           (order_code, customer_id, order_date, requested_delivery_date, status, remarks, created_by)
         VALUES (?, ?, date('now','localtime'), ?, 'pending', ?, ?)`,
      )
      .run(orderCode, customerId.value, deliveryDate.value, remarks.value, user.user_id);

    const orderId = Number(result.lastInsertRowid);
    const insertItem = db.prepare(
      "INSERT INTO order_items (order_id, material_id, quantity, unit) VALUES (?, ?, ?, ?)",
    );
    for (const line of lines) {
      const material = db
        .prepare("SELECT unit FROM materials WHERE material_id = ?")
        .get(line.materialId) as { unit: string };
      insertItem.run(orderId, line.materialId, line.quantity, material.unit);
    }
  });

  insertOrder();
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  return { ok: true, message: `Order ${orderCode} was created.` };
}

export async function updateOrderStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "orders")) {
    return {
      ok: false,
      message: "Your role is not authorized to update order status.",
    };
  }

  const orderId = readId(formData, "orderId", "Order");
  const status = String(formData.get("status") ?? "");
  if (orderId.error) return { ok: false, message: orderId.error };
  if (!ORDER_STATUSES.includes(status)) {
    return { ok: false, message: "Select a valid order status." };
  }

  const db = getDb();
  const order = db
    .prepare("SELECT order_code FROM orders WHERE order_id = ?")
    .get(orderId.value) as { order_code: string } | undefined;
  if (!order) return { ok: false, message: "That order no longer exists." };

  db.prepare(
    "UPDATE orders SET status = ? WHERE order_id = ?",
  ).run(status, orderId.value);

  revalidatePath("/orders");
  revalidatePath("/dashboard");
  return { ok: true, message: `${order.order_code} status updated.` };
}
