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

  const suppliers = db
    .prepare("SELECT supplier_id, supplier_name, contact_details FROM suppliers ORDER BY supplier_name")
    .all() as Array<{
    supplier_id: number;
    supplier_name: string;
    contact_details: string;
  }>;

  const requests = db
    .prepare(
      `SELECT pr.request_id, pr.requested_quantity, pr.reason, pr.status, pr.created_at,
              m.item_code, m.description, m.unit,
              u.full_name AS requested_by_name
       FROM purchase_requests pr
       JOIN materials m ON m.material_id = pr.material_id
       LEFT JOIN users u ON u.user_id = pr.requested_by
       ORDER BY pr.request_id DESC`,
    )
    .all() as Array<{
    request_id: number;
    requested_quantity: number;
    reason: string;
    status: string;
    created_at: string;
    item_code: string;
    description: string;
    unit: string;
    requested_by_name: string | null;
  }>;

  const purchaseOrders = db
    .prepare(
      `SELECT po.po_id, po.po_code, po.order_date, po.status, po.remarks,
              s.supplier_name,
              m.item_code, m.description
       FROM purchase_orders po
       JOIN suppliers s ON s.supplier_id = po.supplier_id
       LEFT JOIN purchase_requests pr ON pr.request_id = po.request_id
       LEFT JOIN materials m ON m.material_id = pr.material_id
       ORDER BY po.po_id DESC`,
    )
    .all() as Array<{
    po_id: number;
    po_code: string;
    order_date: string;
    status: string;
    remarks: string;
    supplier_name: string;
    item_code: string | null;
    description: string | null;
  }>;

  const materials = db
    .prepare(
      "SELECT material_id, item_code, description, unit FROM materials WHERE status = 'active' ORDER BY item_code",
    )
    .all() as Array<{
    material_id: number;
    item_code: string;
    description: string;
    unit: string;
  }>;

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
