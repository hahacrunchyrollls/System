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

  const employees = await db<Employee[]>`
    select employee_id, employee_code, name, qualification, availability_status
    from employees
    order by employee_code
  `;

  const available = employees.filter(
    (employee) => employee.availability_status === "available",
  ).length;
  const operators = employees.filter((employee) =>
    /machinist|operator|finishing|specialist|upholster/i.test(employee.qualification),
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Employees & workshop assignment"
        subtitle="Maintain employee qualifications and availability so workshop and finishing assignments can be checked before confirmation."
      />

      <DemoNotice>
        Workshop operator availability is checked by the Rental module before an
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
          hint="Hold a workshop qualification"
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
