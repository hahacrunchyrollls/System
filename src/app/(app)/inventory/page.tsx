import type { Metadata } from "next";
import { PageHeader, StatCard, DemoNotice } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { Location, Material } from "@/lib/types";
import { InventoryManager } from "./inventory-client";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage() {
  const user = await requireModuleView("inventory");
  const db = getDb();

  const materials = await db<Material[]>`
    select m.material_id, m.item_code, m.description, m.category, m.unit,
           m.quantity, m.reorder_level, m.status, m.location_id,
           m.kind, m.design, m.color, m.size, m.finish, m.reserved_quantity, m.unit_price,
           l.location_code, l.facility_name, l.storage_area
    from materials m
    join locations l on l.location_id = m.location_id
    order by m.item_code
  `;

  const locations = await db<Location[]>`
    select location_id, facility_name, storage_area, location_code
    from locations
    order by location_code
  `;

  const activeCount = materials.filter(
    (m) => m.status === "active" && (m.kind ?? "component") === "component",
  ).length;
  const lowStock = materials.filter(
    (m) => m.status === "active" && m.quantity <= m.reorder_level,
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Inventory & warehouse"
        subtitle="Maintain raw material and hardware records, units of measure, storage locations and on-hand quantities."
      />

      <DemoNotice>
        Inventory records are validated before saving. Item codes must be
        unique and quantities cannot be negative.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Active items"
          value={activeCount}
          hint={`${activeCount} active component records`}
          tone="blue"
        />
        <StatCard
          label="Low stock"
          value={lowStock}
          hint="On hand at or below reorder level"
          tone="amber"
        />
        <StatCard
          label="Storage locations"
          value={locations.length}
          hint="Indoor and outdoor storage areas"
          tone="slate"
        />
      </div>

      <InventoryManager
        materials={materials}
        locations={locations}
        editable={canEdit(user.role, "inventory")}
      />
    </div>
  );
}
