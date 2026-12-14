import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import { ReceivingManager } from "./receiving-client";

export const metadata: Metadata = { title: "Receiving & QC" };

export default async function ReceivingPage() {
  const user = await requireModuleView("receiving");
  const db = getDb();

  const receivings = db
    .prepare(
      `SELECT r.receiving_id, r.receiving_code, r.received_quantity, r.unit,
              r.received_date, r.status, s.supplier_name,
              m.item_code, m.description,
              l.facility_name, l.storage_area, po.po_code,
              (SELECT COUNT(*) FROM inspections i WHERE i.receiving_id = r.receiving_id) AS inspection_count
       FROM receivings r
       JOIN suppliers s ON s.supplier_id = r.supplier_id
       JOIN materials m ON m.material_id = r.material_id
       JOIN locations l ON l.location_id = r.location_id
       LEFT JOIN purchase_orders po ON po.po_id = r.po_id
       ORDER BY r.receiving_id DESC`,
    )
    .all() as Array<{
    receiving_id: number;
    receiving_code: string;
    received_quantity: number;
    unit: string;
    received_date: string;
    status: string;
    supplier_name: string;
    item_code: string;
    description: string;
    facility_name: string;
    storage_area: string;
    po_code: string | null;
    inspection_count: number;
  }>;

  const inspections = db
    .prepare(
      `SELECT i.inspection_id, i.result, i.remarks, i.inspection_date,
              u.full_name AS inspector_name,
              r.receiving_code, r.received_quantity, r.unit,
              m.item_code, m.description
       FROM inspections i
       JOIN receivings r ON r.receiving_id = i.receiving_id
       JOIN materials m ON m.material_id = r.material_id
       LEFT JOIN users u ON u.user_id = i.inspector_id
       ORDER BY i.inspection_id DESC`,
    )
    .all() as Array<{
    inspection_id: number;
    result: string;
    remarks: string;
    inspection_date: string;
    inspector_name: string | null;
    receiving_code: string;
    received_quantity: number;
    unit: string;
    item_code: string;
    description: string;
  }>;

  const suppliers = db
    .prepare("SELECT supplier_id, supplier_name FROM suppliers ORDER BY supplier_name")
    .all() as Array<{ supplier_id: number; supplier_name: string }>;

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

  const locations = db
    .prepare(
      "SELECT location_id, facility_name, storage_area, location_code FROM locations ORDER BY location_code",
    )
    .all() as Array<{
    location_id: number;
    facility_name: string;
    storage_area: string;
    location_code: string;
  }>;

  const purchaseOrders = db
    .prepare(
      "SELECT po_id, po_code FROM purchase_orders ORDER BY po_id DESC",
    )
    .all() as Array<{ po_id: number; po_code: string }>;

  const pendingInspection = receivings.filter((r) => r.inspection_count === 0).length;
  const accepted = inspections.filter((i) => i.result === "accepted").length;
  const flagged = inspections.filter(
    (i) => i.result === "rejected" || i.result === "for_review",
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Goods receiving & quality inspection"
        subtitle="Record delivered materials, then link an inspection record to each receiving transaction."
      />

      <DemoNotice>
        Every inspection must reference a receiving record. Accepting an
        inspection adds the received quantity to on-hand stock exactly once.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Awaiting inspection"
          value={pendingInspection}
          hint="Receiving records without an inspection"
          tone="amber"
        />
        <StatCard
          label="Accepted inspections"
          value={accepted}
          hint="Quantities added to available stock"
          tone="green"
        />
        <StatCard
          label="Rejected / for review"
          value={flagged}
          hint="Nonconforming or pending evidence"
          tone="red"
        />
      </div>

      <ReceivingManager
        receivings={receivings}
        inspections={inspections}
        suppliers={suppliers}
        materials={materials}
        locations={locations}
        purchaseOrders={purchaseOrders}
        editable={canEdit(user.role, "receiving")}
      />
    </div>
  );
}
