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
  const [customer] = await db<[{ customer_id: number }?]>`
    select customer_id from customers where customer_id = ${customerId.value}
  `;
  if (!customer) {
    return {
      ok: false,
      message: "Please select a valid customer.",
      errors: { customerId: "Select a valid customer." },
    };
  }

  for (const line of lines) {
    const [material] = await db<[{ material_id: number }?]>`
      select material_id from materials where material_id = ${line.materialId}
    `;
    if (!material) {
      return {
        ok: false,
        message: "One of the selected materials no longer exists.",
        errors: { items: "Refresh the page and select the materials again." },
      };
    }
  }

  const [{ next }] = await db<[{ next: number }]>`
    select coalesce(max(order_id), 0) + 1 as next from orders
  `;
  const orderCode = `ORD-${1000 + next}`;

  await db.begin(async (tx) => {
    const [{ order_id: orderId }] = await tx<[{ order_id: number }]>`
      insert into orders
        (order_code, customer_id, order_date, requested_delivery_date, status, remarks, created_by)
      values (${orderCode}, ${customerId.value}, current_date, ${deliveryDate.value},
              'pending', ${remarks.value}, ${user.user_id})
      returning order_id
    `;

    for (const line of lines) {
      const [material] = await tx<[{ unit: string }]>`
        select unit from materials where material_id = ${line.materialId}
      `;
      await tx`
        insert into order_items (order_id, material_id, quantity, unit)
        values (${orderId}, ${line.materialId}, ${line.quantity}, ${material.unit})
      `;
    }
  });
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
  const [order] = await db<[{ order_code: string }?]>`
    select order_code from orders where order_id = ${orderId.value}
  `;
  if (!order) return { ok: false, message: "That order no longer exists." };

  await db`
    update orders set status = ${status} where order_id = ${orderId.value}
  `;

  revalidatePath("/orders");
  revalidatePath("/dashboard");
  return { ok: true, message: `${order.order_code} status updated.` };
}
