import type { Metadata } from "next";
import { DemoNotice, PageHeader } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { productAvailability } from "@/lib/atp";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { OrderLine, OrderRow } from "@/lib/types";
import { OrdersManager } from "./orders-client";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const user = await requireModuleView("orders");
  const db = getDb();

  const orders = await db<OrderRow[]>`
    select o.order_id, o.order_code, o.order_date, o.requested_delivery_date,
           o.status, o.channel, o.remarks, c.customer_name, c.customer_type,
           u.full_name as created_by_name,
           (select count(*) from order_items oi where oi.order_id = o.order_id)::int as item_count,
           (select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = o.order_id) as total_quantity
    from orders o
    join customers c on c.customer_id = o.customer_id
    left join users u on u.user_id = o.created_by
    order by o.order_id desc
  `;

  const lines = await db<OrderLine[]>`
    select oi.order_id, oi.material_id, oi.quantity, oi.unit, oi.unit_price,
           m.item_code, m.description, m.design, m.color, m.size, m.finish
    from order_items oi
    join materials m on m.material_id = oi.material_id
    order by oi.order_id desc, oi.order_item_id
  `;

  const customers = await db<
    Array<{
      customer_id: number;
      customer_name: string;
      customer_type: string;
    }>
  >`
    select customer_id, customer_name, customer_type
    from customers
    order by customer_name
  `;

  const products = await db<
    Array<{
      material_id: number;
      item_code: string;
      description: string;
      unit: string;
      quantity: number;
      status: string;
      design: string;
      color: string;
      size: string;
      finish: string;
    }>
  >`
    select material_id, item_code, description, unit, quantity, status,
           design, color, size, finish
    from materials
    where status = 'active' and kind = 'product'
    order by item_code
  `;

  // Live promise: complete kits available from uncommitted component stock.
  const atp = await productAvailability(products.map((p) => p.material_id));
  const materials = products.map((product) => ({
    ...product,
    available: atp.get(product.material_id) ?? 0,
  }));

  return (
    <div className="animate-rise">
      <PageHeader
        title="Customer furniture orders"
        subtitle="Record customer furniture requests, quantities and delivery requirements, then track their status."
      />

      <DemoNotice>
        Every line is a finished-goods variant and is promised against the
        uncommitted components of its bill of materials. Confirming an order
        reserves those components; cancelling releases them, and delivering
        issues the stock.
      </DemoNotice>

      <OrdersManager
        orders={orders}
        lines={lines}
        customers={customers}
        materials={materials}
        editable={canEdit(user.role, "orders")}
      />
    </div>
  );
}
