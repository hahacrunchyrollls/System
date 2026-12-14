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

  const equipment = await db<Equipment[]>`
    select equipment_id, equipment_code, equipment_type, condition_status,
           availability_status, remarks
    from equipment
    order by equipment_code
  `;

  const reservations = await db<ReservationRow[]>`
    select r.reservation_id, r.reservation_code, r.start_date, r.end_date, r.status,
           c.customer_name, e.equipment_code, e.equipment_type,
           emp.name as operator_name
    from reservations r
    join customers c on c.customer_id = r.customer_id
    join equipment e on e.equipment_id = r.equipment_id
    left join employees emp on emp.employee_id = r.operator_id
    order by r.reservation_id desc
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

  const operators = await db<
    Array<{
      employee_id: number;
      name: string;
      qualification: string;
      availability_status: string;
    }>
  >`
    select employee_id, name, qualification, availability_status
    from employees
    where availability_status = 'available'
      and (qualification ilike '%Machinist%'
           or qualification ilike '%Upholster%'
           or qualification ilike '%Finishing%')
    order by name
  `;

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
        title="Production equipment rental & reservations"
        subtitle="Check production equipment status and operator availability before confirming a reservation."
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
          hint="Cleared for production use"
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
