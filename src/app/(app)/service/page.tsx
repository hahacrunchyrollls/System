import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import { ServiceManager } from "./service-client";

export const metadata: Metadata = { title: "Customer service" };

export default async function ServicePage() {
  const user = await requireModuleView("service");
  const db = getDb();

  const complaints = db
    .prepare(
      `SELECT c.complaint_id, c.complaint_type, c.details, c.status, c.created_at,
              cu.customer_name, o.order_code
       FROM complaints c
       JOIN customers cu ON cu.customer_id = c.customer_id
       LEFT JOIN orders o ON o.order_id = c.order_id
       ORDER BY c.complaint_id DESC`,
    )
    .all() as Array<{
    complaint_id: number;
    complaint_type: string;
    details: string;
    status: string;
    created_at: string;
    customer_name: string;
    order_code: string | null;
  }>;

  const replacements = db
    .prepare(
      `SELECT r.replacement_id, r.reason, r.status, r.created_at,
              o.order_code, cu.customer_name, c.complaint_type
       FROM replacement_requests r
       JOIN orders o ON o.order_id = r.order_id
       JOIN customers cu ON cu.customer_id = o.customer_id
       LEFT JOIN complaints c ON c.complaint_id = r.complaint_id
       ORDER BY r.replacement_id DESC`,
    )
    .all() as Array<{
    replacement_id: number;
    reason: string;
    status: string;
    created_at: string;
    order_code: string;
    customer_name: string;
    complaint_type: string | null;
  }>;

  const customers = db
    .prepare(
      "SELECT customer_id, customer_name, customer_type FROM customers ORDER BY customer_name",
    )
    .all() as Array<{
    customer_id: number;
    customer_name: string;
    customer_type: string;
  }>;

  const orders = db
    .prepare(
      `SELECT o.order_id, o.order_code, c.customer_name
       FROM orders o JOIN customers c ON c.customer_id = o.customer_id
       ORDER BY o.order_id DESC`,
    )
    .all() as Array<{
    order_id: number;
    order_code: string;
    customer_name: string;
  }>;

  const openComplaints = complaints.filter((c) =>
    ["open", "investigating"].includes(c.status),
  ).length;
  const pendingReplacements = replacements.filter(
    (r) => r.status === "pending_verification",
  ).length;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Customer service & replacements"
        subtitle="Record delivery, rental and quality concerns, and verify replacement requests against related orders."
      />

      <DemoNotice>
        A replacement request must include a reason and reference an existing
        order so verification stays traceable.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Complaints"
          value={complaints.length}
          hint={`${openComplaints} open or under investigation`}
          tone="violet"
        />
        <StatCard
          label="Replacement requests"
          value={replacements.length}
          hint={`${pendingReplacements} pending verification`}
          tone="amber"
        />
        <StatCard
          label="Resolved complaints"
          value={complaints.filter((c) => ["resolved", "closed"].includes(c.status)).length}
          hint="Closed service cases"
          tone="green"
        />
      </div>

      <ServiceManager
        complaints={complaints}
        replacements={replacements}
        customers={customers}
        orders={orders}
        editable={canEdit(user.role, "service")}
      />
    </div>
  );
}
