import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { Equipment } from "@/lib/types";
import { MaintenanceManager } from "./maintenance-client";

export const metadata: Metadata = { title: "Maintenance" };

export default async function MaintenancePage() {
  const user = await requireModuleView("maintenance");
  const db = getDb();

  const equipment = await db<Equipment[]>`
    select equipment_id, equipment_code, equipment_type, condition_status,
           availability_status, remarks
    from equipment
    order by equipment_code
  `;

  const records = await db<
    Array<{
      maintenance_id: number;
      due_date: string | Date;
      work_date: string | Date | null;
      status: string;
      remarks: string;
      equipment_code: string;
      equipment_type: string;
      availability_status: string;
    }>
  >`
    select m.maintenance_id, m.due_date, m.work_date, m.status, m.remarks,
           e.equipment_code, e.equipment_type, e.availability_status
    from maintenance m
    join equipment e on e.equipment_id = m.equipment_id
    order by (m.status = 'completed'), m.due_date asc
  `;

  const overdue = records.filter(
    (record) =>
      record.status !== "completed" &&
      new Date(record.due_date).getTime() < new Date().setHours(0, 0, 0, 0),
  ).length;
  const open = records.filter((record) => record.status !== "completed").length;
  const awaitingClearance = equipment.filter((unit) =>
    ["under_maintenance", "awaiting_inspection"].includes(unit.availability_status),
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Production equipment maintenance & condition"
        subtitle="Track preventive maintenance due dates, record completion and manage inspection clearance for production equipment."
      />

      <DemoNotice>
        Scheduling maintenance blocks the unit from rental. Completing the work
        moves the unit to <b>Awaiting inspection</b>; only an explicit clearance
        restores it to <b>Available</b>.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Open maintenance"
          value={open}
          hint="Scheduled, in progress or overdue"
          tone="blue"
        />
        <StatCard
          label="Overdue"
          value={overdue}
          hint="Past the scheduled due date"
          tone="red"
        />
        <StatCard
          label="Awaiting clearance"
          value={awaitingClearance}
          hint="Under maintenance or awaiting inspection"
          tone="amber"
        />
      </div>

      <MaintenanceManager
        equipment={equipment}
        records={records}
        editable={canEdit(user.role, "maintenance")}
      />
    </div>
  );
}
