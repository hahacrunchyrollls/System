import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { Employee } from "@/lib/types";
import { EmployeesManager } from "./employees-client";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage() {
  const user = await requireModuleView("employees");
  const db = getDb();

  const employees = db
    .prepare(
      `SELECT employee_id, employee_code, name, qualification, availability_status
       FROM employees ORDER BY employee_code`,
    )
    .all() as Employee[];

  const available = employees.filter(
    (employee) => employee.availability_status === "available",
  ).length;
  const operators = employees.filter((employee) =>
    /operator/i.test(employee.qualification),
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Employees & operator assignment"
        subtitle="Maintain employee qualifications and availability so rental assignments can be checked before confirmation."
      />

      <DemoNotice>
        Operator availability is checked by the Rental module before an
        assignment is accepted.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Employees"
          value={employees.length}
          hint="Sample personnel records"
          tone="blue"
        />
        <StatCard
          label="Available"
          value={available}
          hint="Eligible for assignment"
          tone="green"
        />
        <StatCard
          label="Qualified operators"
          value={operators}
          hint="Hold an operator qualification"
          tone="violet"
        />
      </div>

      <EmployeesManager
        employees={employees}
        editable={canEdit(user.role, "employees")}
      />
    </div>
  );
}
