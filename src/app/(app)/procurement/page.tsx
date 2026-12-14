import type { Metadata } from "next";
import { DemoNotice, PageHeader } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import { ProcurementManager } from "./procurement-client";

export const metadata: Metadata = { title: "Procurement" };

export default async function ProcurementPage() {
  const user = await requireModuleView("procurement");
  const db = getDb();

  const suppliers = await db<
    Array<{
      supplier_id: number;
      supplier_name: string;
      contact_details: string;
    }>
  >`
    select supplier_id, supplier_name, contact_details
    from suppliers
    order by supplier_name
  `;

  const requests = await db<
    Array<{
      request_id: number;
      requested_quantity: number;
      reason: string;
      status: string;
      created_at: string | Date;
      item_code: string;
      description: string;
      unit: string;
      requested_by_name: string | null;
    }>
  >`
    select pr.request_id, pr.requested_quantity, pr.reason, pr.status, pr.created_at,
           m.item_code, m.description, m.unit,
           u.full_name as requested_by_name
    from purchase_requests pr
    join materials m on m.material_id = pr.material_id
    left join users u on u.user_id = pr.requested_by
    order by pr.request_id desc
  `;

  const purchaseOrders = await db<
    Array<{
      po_id: number;
      po_code: string;
      order_date: string | Date;
      status: string;
      remarks: string;
      supplier_name: string;
      item_code: string | null;
      description: string | null;
    }>
  >`
    select po.po_id, po.po_code, po.order_date, po.status, po.remarks,
           s.supplier_name,
           m.item_code, m.description
    from purchase_orders po
    join suppliers s on s.supplier_id = po.supplier_id
    left join purchase_requests pr on pr.request_id = po.request_id
    left join materials m on m.material_id = pr.material_id
    order by po.po_id desc
  `;

  const materials = await db<
    Array<{
      material_id: number;
      item_code: string;
      description: string;
      unit: string;
    }>
  >`
    select material_id, item_code, description, unit
    from materials
    where status = 'active'
    order by item_code
  `;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Procurement & suppliers"
        subtitle="Record suppliers, replenishment requests and purchase orders linked to the material requirement."
      />

      <DemoNotice>
        Purchase requests can be linked to purchase orders so the request-to-order
        chain stays traceable. Receiving is recorded in the Receiving &amp; QC
        module.
      </DemoNotice>

      <ProcurementManager
        suppliers={suppliers}
        requests={requests}
        purchaseOrders={purchaseOrders}
        materials={materials}
        editable={canEdit(user.role, "procurement")}
      />
    </div>
  );
}
