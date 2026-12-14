import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { Equipment, ReservationRow } from "@/lib/types";
import { RentalManager } from "./rental-client";

export const metadata: Metadata = { title: "Equipment rental" };

export default async function RentalPage() {
  const user = await requireModuleView("rental");
  const db = getDb();

  const equipment = db
    .prepare(
      `SELECT equipment_id, equipment_code, equipment_type, condition_status,
              availability_status, remarks
       FROM equipment ORDER BY equipment_code`,
    )
    .all() as Equipment[];

  const reservations = db
    .prepare(
      `SELECT r.reservation_id, r.reservation_code, r.start_date, r.end_date, r.status,
              c.customer_name, e.equipment_code, e.equipment_type,
              emp.name AS operator_name
       FROM reservations r
       JOIN customers c ON c.customer_id = r.customer_id
       JOIN equipment e ON e.equipment_id = r.equipment_id
       LEFT JOIN employees emp ON emp.employee_id = r.operator_id
       ORDER BY r.reservation_id DESC`,
    )
    .all() as ReservationRow[];

  const customers = db
    .prepare(
      "SELECT customer_id, customer_name, customer_type FROM customers ORDER BY customer_name",
    )
    .all() as Array<{
    customer_id: number;
    customer_name: string;
    customer_type: string;
  }>;

  const operators = db
    .prepare(
      `SELECT employee_id, name, qualification, availability_status
       FROM employees
       WHERE availability_status = 'available' AND qualification LIKE '%Operator%'
       ORDER BY name`,
    )
    .all() as Array<{
    employee_id: number;
    name: string;
    qualification: string;
    availability_status: string;
  }>;

  const available = equipment.filter(
    (unit) => unit.availability_status === "available",
  ).length;
  const reserved = equipment.filter(
    (unit) => unit.availability_status === "reserved",
  ).length;
  const blocked = equipment.filter((unit) =>
    ["under_maintenance", "awaiting_inspection"].includes(unit.availability_status),
  ).length;
  const activeReservations = reservations.filter((r) => r.status === "confirmed").length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Equipment rental & reservations"
        subtitle="Check equipment status and operator availability before confirming a rental reservation."
      />

      <DemoNotice>
        Units under maintenance or awaiting inspection are blocked from release.
        Reservations are checked against overlapping bookings, and operators
        must be available and qualified.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Available units"
          value={available}
          hint="Cleared for rental release"
          tone="green"
        />
        <StatCard
          label="Reserved units"
          value={reserved}
          hint="Held for confirmed reservations"
          tone="blue"
        />
        <StatCard
          label="Blocked units"
          value={blocked}
          hint="Maintenance or inspection pending"
          tone="red"
        />
        <StatCard
          label="Active reservations"
          value={activeReservations}
          hint="Confirmed and not yet returned"
          tone="violet"
        />
      </div>

      <RentalManager
        equipment={equipment}
        reservations={reservations}
        customers={customers}
        operators={operators}
        editable={canEdit(user.role, "rental")}
      />
    </div>
  );
}
