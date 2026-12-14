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

  const equipment = db
    .prepare(
      `SELECT equipment_id, equipment_code, equipment_type, condition_status,
              availability_status, remarks
       FROM equipment ORDER BY equipment_code`,
    )
    .all() as Equipment[];

  const records = db
    .prepare(
      `SELECT m.maintenance_id, m.due_date, m.work_date, m.status, m.remarks,
              e.equipment_code, e.equipment_type, e.availability_status
       FROM maintenance m
       JOIN equipment e ON e.equipment_id = m.equipment_id
       ORDER BY m.status != 'completed' DESC, m.due_date ASC`,
    )
    .all() as Array<{
    maintenance_id: number;
    due_date: string;
    work_date: string | null;
    status: string;
    remarks: string;
    equipment_code: string;
    equipment_type: string;
    availability_status: string;
  }>;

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
        title="Equipment maintenance & condition"
        subtitle="Track preventive maintenance due dates, record completion and manage inspection clearance."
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
