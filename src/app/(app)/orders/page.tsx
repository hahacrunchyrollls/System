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

  const orders = db
    .prepare(
      `SELECT o.order_id, o.order_code, o.order_date, o.requested_delivery_date,
              o.status, o.remarks, c.customer_name,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count,
              (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.order_id) AS total_quantity
       FROM orders o
       JOIN customers c ON c.customer_id = o.customer_id
       ORDER BY o.order_id DESC`,
    )
    .all() as OrderRow[];

  const customers = db
    .prepare("SELECT customer_id, customer_name, customer_type FROM customers ORDER BY customer_name")
    .all() as Array<{
    customer_id: number;
    customer_name: string;
    customer_type: string;
  }>;

  const materials = db
    .prepare(
      `SELECT material_id, item_code, description, unit, quantity, status
       FROM materials WHERE status = 'active' ORDER BY item_code`,
    )
    .all() as Array<{
    material_id: number;
    item_code: string;
    description: string;
    unit: string;
    quantity: number;
    status: string;
  }>;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Customer & material orders"
        subtitle="Record customer material requests, quantities and delivery requirements, then track their status."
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
