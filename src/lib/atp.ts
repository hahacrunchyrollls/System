import { getDb } from "./db";

/**
 * Available-to-Promise helpers.
 *
 * A product is promised against its bill of materials: the number of complete
 * kits that can be built from uncommitted component stock. A product with no
 * BOM is promised against its own on-hand quantity. `reserved_quantity` is the
 * units already committed to confirmed orders, so the promise is
 * quantity - reserved everywhere.
 */

type Sql = ReturnType<typeof getDb>;

export async function productAvailability(
  productIds: number[],
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (productIds.length === 0) return result;

  const sql = getDb();
  const ids = productIds;

  const products = await sql<
    Array<{ material_id: number; quantity: number; reserved_quantity: number }>
  >`
    select material_id, quantity, reserved_quantity
    from materials
    where material_id in ${sql(ids)}
  `;

  const components = await sql<
    Array<{
      product_id: number;
      per_unit: number;
      on_hand: number;
      reserved: number;
    }>
  >`
    select b.product_id, b.quantity as per_unit,
           c.quantity as on_hand, c.reserved_quantity as reserved
    from bom_items b
    join materials c on c.material_id = b.component_id
    where b.product_id in ${sql(ids)}
  `;

  for (const product of products) {
    const parts = components.filter((c) => c.product_id === product.material_id);
    if (parts.length === 0) {
      result.set(
        product.material_id,
        Math.max(0, product.quantity - product.reserved_quantity),
      );
      continue;
    }
    // Complete kits available = the tightest component.
    let kits = Number.POSITIVE_INFINITY;
    for (const part of parts) {
      const free = part.on_hand - part.reserved;
      kits = Math.min(kits, Math.floor(free / part.per_unit));
    }
    result.set(product.material_id, Math.max(0, kits));
  }

  return result;
}

async function adjustStock(
  tx: Sql,
  materialId: number,
  reservedDelta: number,
  consumeQuantity: number,
): Promise<void> {
  if (consumeQuantity > 0) {
    await tx`
      update materials
      set reserved_quantity = greatest(0, reserved_quantity + ${reservedDelta}),
          quantity = greatest(0, quantity - ${consumeQuantity}),
          updated_at = now()
      where material_id = ${materialId}
    `;
    return;
  }
  await tx`
    update materials
    set reserved_quantity = greatest(0, reserved_quantity + ${reservedDelta}),
        updated_at = now()
    where material_id = ${materialId}
  `;
}

/**
 * Move the reservations for one order.
 *
 * direction  1 = reserve (order confirmed)
 *           -1 = release (order cancelled)
 * With `consume`, the same move also takes the stock out of on-hand: goods are
 * issued when the order is delivered.
 */
export async function moveReservation(
  tx: Sql,
  orderId: number,
  direction: 1 | -1,
  consume = false,
): Promise<void> {
  const lines = await tx<Array<{ material_id: number; quantity: number }>>`
    select material_id, quantity from order_items where order_id = ${orderId}
  `;

  for (const line of lines) {
    const parts = await tx<Array<{ component_id: number; quantity: number }>>`
      select component_id, quantity from bom_items where product_id = ${line.material_id}
    `;

    if (parts.length === 0) {
      await adjustStock(
        tx,
        line.material_id,
        direction * line.quantity,
        consume ? line.quantity : 0,
      );
      continue;
    }

    for (const part of parts) {
      const amount = part.quantity * line.quantity;
      await adjustStock(tx, part.component_id, direction * amount, consume ? amount : 0);
    }
  }
}
