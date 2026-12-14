import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { Customer } from "@/lib/types";
import { CustomersManager } from "./customers-client";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  const user = await requireModuleView("customers");
  const db = getDb();

  const customers = await db<Customer[]>`
    select customer_id, customer_name, contact_details, customer_type,
           email, address, status
    from customers
    order by customer_name
  `;

  const active = customers.filter((c) => c.status === "active").length;
  const commercial = customers.filter((c) =>
    ["corporate", "hotel", "developer", "government", "retailer"].includes(
      c.customer_type,
    ),
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Customer profiles"
        subtitle="Omnichannel customer records — showroom buyers, corporate accounts and project clients — used by orders and after-sales service."
      />

      <DemoNotice>
        Orders and service tickets reference these profiles. Archiving a
        customer keeps their history and removes them from new order entry.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Customer profiles"
          value={customers.length}
          hint={`${active} active accounts`}
          tone="blue"
        />
        <StatCard
          label="Commercial accounts"
          value={commercial}
          hint="Corporate, hotel, retail and project clients"
          tone="violet"
        />
        <StatCard
          label="Channels"
          value="4"
          hint="Showroom, telephone, social, corporate"
          tone="slate"
        />
      </div>

      <CustomersManager
        customers={customers}
        editable={canEdit(user.role, "customers")}
      />
    </div>
  );
}
