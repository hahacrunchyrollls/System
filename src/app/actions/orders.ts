"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readText } from "@/lib/validation";
import { moveReservation, productAvailability } from "@/lib/atp";

const CHANNELS = ["showroom", "phone", "social", "corporate"];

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
  const channel = String(formData.get("channel") ?? "showroom");
  const deliveryDate = readText(formData, "deliveryDate", "Delivery date");
  const remarks = readText(formData, "remarks", "Remarks", {
    required: false,
    max: 300,
  });

  const errors: Record<string, string> = {};
  if (customerId.error) errors.customerId = customerId.error;
  if (!CHANNELS.includes(channel)) errors.channel = "Select a valid order channel.";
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
    const [product] = await db<[{ material_id: number; kind: string }?]>`
      select material_id, kind from materials
      where material_id = ${line.materialId} and kind = 'product' and status = 'active'
    `;
    if (!product) {
      return {
        ok: false,
        message: "One of the selected products no longer exists.",
        errors: { items: "Refresh the page and select the products again." },
      };
    }
  }

  // Real-time ATP: a line may not exceed the complete kits available right now.
  const availability = await productAvailability(lines.map((l) => l.materialId));
  const short = lines.find(
    (line) => line.quantity > (availability.get(line.materialId) ?? 0),
  );
  if (short) {
    return {
      ok: false,
      message:
        "A selected product does not have enough uncommitted stock to promise this quantity. Confirm the order once stock is replenished or lower the quantity.",
      errors: { items: "Requested quantity exceeds available-to-promise stock." },
    };
  }

  const [{ next }] = await db<[{ next: number }]>`
    select coalesce(max(order_id), 0) + 1 as next from orders
  `;
  const orderCode = `ORD-${1000 + next}`;

  await db.begin(async (tx) => {
    const [{ order_id: orderId }] = await tx<[{ order_id: number }]>`
      insert into orders
        (order_code, customer_id, order_date, requested_delivery_date, status, channel, remarks, created_by)
      values (${orderCode}, ${customerId.value}, current_date, ${deliveryDate.value},
              'pending', ${channel}, ${remarks.value}, ${user.user_id})
      returning order_id
    `;

    for (const line of lines) {
      const [material] = await tx<[{ unit: string; unit_price: number }]>`
        select unit, unit_price from materials where material_id = ${line.materialId}
      `;
      await tx`
        insert into order_items (order_id, material_id, quantity, unit, unit_price)
        values (${orderId}, ${line.materialId}, ${line.quantity}, ${material.unit},
                ${material.unit_price})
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
  const [order] = await db<[{ order_code: string; status: string }?]>`
    select order_code, status from orders where order_id = ${orderId.value}
  `;
  if (!order) return { ok: false, message: "That order no longer exists." };

  const previous = order.status;
  if (previous === status) {
    return { ok: true, message: `${order.order_code} is already ${status}.` };
  }

  const holdsStock = ["confirmed", "processing", "ready"].includes(previous);
  const willHoldStock = ["confirmed", "processing", "ready"].includes(status);

  // Reserve on the move to confirmed; release on cancellation; release and
  // issue the goods on delivery. Anything else is a plain status change.
  const reserve = !holdsStock && willHoldStock;
  const release = holdsStock && !willHoldStock;
  const deliver = status === "delivered";

  if (reserve) {
    const lines = await db<Array<{ material_id: number; quantity: number }>>`
      select material_id, quantity from order_items where order_id = ${orderId.value}
    `;
    const availability = await productAvailability(lines.map((l) => l.material_id));
    const short = lines.find(
      (line) => line.quantity > (availability.get(line.material_id) ?? 0),
    );
    if (short) {
      return {
        ok: false,
        message:
          "Stock is no longer available to promise for this order. Replenish the components or reduce the quantity before confirming.",
      };
    }
  }

  if (reserve || release || deliver) {
    await db.begin(async (tx) => {
      if (reserve) await moveReservation(tx, orderId.value, 1);
      if (release) await moveReservation(tx, orderId.value, -1);
      if (deliver) await moveReservation(tx, orderId.value, -1, true);
      await tx`update orders set status = ${status} where order_id = ${orderId.value}`;
    });
  } else {
    await db`update orders set status = ${status} where order_id = ${orderId.value}`;
  }

  revalidatePath("/orders");
  revalidatePath("/dashboard");
  revalidatePath("/inventory");
  return { ok: true, message: `${order.order_code} status updated.` };
}
