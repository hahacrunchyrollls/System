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

  const receivings = await db<
    Array<{
    receiving_id: number;
    receiving_code: string;
    received_quantity: number;
    unit: string;
    received_date: string | Date;
    status: string;
    supplier_name: string;
    item_code: string;
    description: string;
    facility_name: string;
    storage_area: string;
      po_code: string | null;
      inspection_count: number;
    }>
  >`
    select r.receiving_id, r.receiving_code, r.received_quantity, r.unit,
           r.received_date, r.status, s.supplier_name,
           m.item_code, m.description,
           l.facility_name, l.storage_area, po.po_code,
           (select count(*) from inspections i where i.receiving_id = r.receiving_id)::int as inspection_count
    from receivings r
    join suppliers s on s.supplier_id = r.supplier_id
    join materials m on m.material_id = r.material_id
    join locations l on l.location_id = r.location_id
    left join purchase_orders po on po.po_id = r.po_id
    order by r.receiving_id desc
  `;

  const inspections = await db<
    Array<{
    inspection_id: number;
    result: string;
    remarks: string;
    inspection_date: string | Date;
    inspector_name: string | null;
    receiving_code: string;
    received_quantity: number;
    unit: string;
      item_code: string;
      description: string;
    }>
  >`
    select i.inspection_id, i.result, i.remarks, i.inspection_date,
           u.full_name as inspector_name,
           r.receiving_code, r.received_quantity, r.unit,
           m.item_code, m.description
    from inspections i
    join receivings r on r.receiving_id = i.receiving_id
    join materials m on m.material_id = r.material_id
    left join users u on u.user_id = i.inspector_id
    order by i.inspection_id desc
  `;

  const suppliers = await db<Array<{ supplier_id: number; supplier_name: string }>>`
    select supplier_id, supplier_name from suppliers order by supplier_name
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

  const locations = await db<
    Array<{
      location_id: number;
      facility_name: string;
      storage_area: string;
      location_code: string;
    }>
  >`
    select location_id, facility_name, storage_area, location_code
    from locations
    order by location_code
  `;

  const purchaseOrders = await db<Array<{ po_id: number; po_code: string }>>`
    select po_id, po_code from purchase_orders order by po_id desc
  `;

  const pendingInspection = receivings.filter((r) => r.inspection_count === 0).length;
  const accepted = inspections.filter((i) => i.result === "accepted").length;
  const flagged = inspections.filter(
    (i) => i.result === "rejected" || i.result === "for_review",
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Goods receiving & quality inspection"
        subtitle="Record delivered materials and components, then link an inspection record to each receiving transaction."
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
