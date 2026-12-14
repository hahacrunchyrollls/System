import type { Metadata } from "next";
import { DemoNotice, PageHeader } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { OrderRow } from "@/lib/types";
import { OrdersManager } from "./orders-client";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const user = await requireModuleView("orders");
  const db = getDb();

  const orders = await db<OrderRow[]>`
    select o.order_id, o.order_code, o.order_date, o.requested_delivery_date,
           o.status, o.remarks, c.customer_name,
           (select count(*) from order_items oi where oi.order_id = o.order_id)::int as item_count,
           (select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = o.order_id) as total_quantity
    from orders o
    join customers c on c.customer_id = o.customer_id
    order by o.order_id desc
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

  const materials = await db<
    Array<{
      material_id: number;
      item_code: string;
      description: string;
      unit: string;
      quantity: number;
      status: string;
    }>
  >`
    select material_id, item_code, description, unit, quantity, status
    from materials
    where status = 'active'
    order by item_code
  `;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Customer furniture orders"
        subtitle="Record customer furniture requests, quantities and delivery requirements, then track their status."
      />

      <DemoNotice>
        Orders are saved to the database and linked to inventory records. Stock
        is checked on screen while encoding, but quantities are not deducted
        automatically — prepare and release is a warehouse activity.
      </DemoNotice>

      <OrdersManager
        orders={orders}
        customers={customers}
        materials={materials}
        editable={canEdit(user.role, "orders")}
      />
    </div>
  );
}
