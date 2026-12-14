import type { Metadata } from "next";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { formatDate, statusLabel, statusTone } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyRow, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };

type CountRow = { count: number };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await requireModuleView("dashboard");
  const { denied } = await searchParams;
  const db = getDb();

  const openOrders = (await db<[CountRow]>`
    select count(*)::int as count from orders
    where status not in ('delivered', 'cancelled')
  `)[0].count;
  const lateDeliveries = (await db<[CountRow]>`
    select count(*)::int as count from orders
    where requested_delivery_date < current_date
      and status not in ('delivered', 'cancelled')
  `)[0].count;
  const activeMaterials = (await db<[CountRow]>`
    select count(*)::int as count from materials where status = 'active'
  `)[0].count;
  const lowStock = (await db<[CountRow]>`
    select count(*)::int as count from materials
    where status = 'active' and quantity <= reorder_level
  `)[0].count;
  const availableEquipment = (await db<[CountRow]>`
    select count(*)::int as count from equipment where availability_status = 'available'
  `)[0].count;
  const awaitingInspection = (await db<[CountRow]>`
    select count(*)::int as count from equipment where availability_status = 'awaiting_inspection'
  `)[0].count;
  const overdueMaintenance = (await db<[CountRow]>`
    select count(*)::int as count from maintenance
    where status <> 'completed' and due_date < current_date
  `)[0].count;
  const openComplaints = (await db<[CountRow]>`
    select count(*)::int as count from complaints where status in ('open', 'investigating')
  `)[0].count;
  const pendingReplacements = (await db<[CountRow]>`
    select count(*)::int as count from replacement_requests where status = 'pending_verification'
  `)[0].count;

  const lateOrders = await db<
    Array<{
      order_id: number;
      order_code: string;
      requested_delivery_date: string | Date;
      status: string;
      customer_name: string;
    }>
  >`
    select o.order_id, o.order_code, o.requested_delivery_date, o.status,
           c.customer_name
    from orders o
    join customers c on c.customer_id = o.customer_id
    where o.requested_delivery_date < current_date
      and o.status not in ('delivered', 'cancelled')
    order by o.requested_delivery_date asc
    limit 5
  `;

  const overdueRows = await db<
    Array<{
      maintenance_id: number;
      due_date: string | Date;
      status: string;
      remarks: string;
      equipment_code: string;
      equipment_type: string;
    }>
  >`
    select m.maintenance_id, m.due_date, m.status, m.remarks,
           e.equipment_code, e.equipment_type
    from maintenance m
    join equipment e on e.equipment_id = m.equipment_id
    where m.status <> 'completed' and m.due_date < current_date
    order by m.due_date asc
    limit 5
  `;

  const fleet = await db<Array<{ availability_status: string; count: number }>>`
    select availability_status, count(*)::int as count
    from equipment
    group by availability_status
  `;

  const recentOrders = await db<
    Array<{
      order_id: number;
      order_code: string;
      order_date: string | Date;
      requested_delivery_date: string | Date;
      status: string;
      customer_name: string;
      item_count: number;
    }>
  >`
    select o.order_id, o.order_code, o.order_date, o.requested_delivery_date,
           o.status, c.customer_name,
           (select count(*) from order_items oi where oi.order_id = o.order_id)::int as item_count
    from orders o
    join customers c on c.customer_id = o.customer_id
    order by o.order_id desc
    limit 6
  `;

  const today = new Intl.DateTimeFormat("en-PH", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="animate-rise">
      <PageHeader
        title={`Good day, ${user.full_name.split(" ")[0]}`}
        subtitle="Consolidated view of furniture orders, stock, production, maintenance and service concerns."
        meta={
          <div className="text-right">
            <p className="text-xs font-medium text-stone-500">{today}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-brand-700">
              {ROLE_LABELS[user.role as Role] ?? user.role}
            </p>
          </div>
        }
      />

      {denied ? (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span className="mt-px font-bold">!</span>
          <p>
            Your role does not have access to that module. Contact the system
            administrator if you believe this is a mistake.
          </p>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open orders"
          value={openOrders}
          hint="Awaiting fulfillment or delivery"
          tone="blue"
        />
        <StatCard
          label="Late deliveries"
          value={lateDeliveries}
          hint="Past the agreed delivery date"
          tone="red"
        />
        <StatCard
          label="Low-stock materials"
          value={lowStock}
          hint={`${activeMaterials} active material records`}
          tone="amber"
        />
        <StatCard
          label="Available production equipment"
          value={availableEquipment}
          hint="Cleared for production use"
          tone="green"
        />
        <StatCard
          label="Overdue maintenance"
          value={overdueMaintenance}
          hint="Past the scheduled due date"
          tone="red"
        />
        <StatCard
          label="Awaiting inspection"
          value={awaitingInspection}
          hint="Cannot be released for production"
          tone="orange"
        />
        <StatCard
          label="Open complaints"
          value={openComplaints}
          hint="Open or under investigation"
          tone="violet"
        />
        <StatCard
          label="Replacement requests"
          value={pendingReplacements}
          hint="Pending verification"
          tone="amber"
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Late deliveries"
            subtitle="Orders past the requested delivery date"
          />
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-b border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Order</th>
                  <th className="th">Customer</th>
                  <th className="th">Due</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {lateOrders.length === 0 ? (
                  <EmptyRow colSpan={4} message="No late deliveries. Nice." />
                ) : (
                  lateOrders.map((order) => (
                    <tr key={order.order_id}>
                      <td className="td font-mono text-xs font-semibold">
                        {order.order_code}
                      </td>
                      <td className="td">{order.customer_name}</td>
                      <td className="td whitespace-nowrap text-red-600">
                        {formatDate(order.requested_delivery_date)}
                      </td>
                      <td className="td">
                        <Badge tone={statusTone(order.status)}>
                          {statusLabel(order.status)}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Overdue maintenance"
            subtitle="Production equipment that may not be cleared for use"
          />
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-b border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Equipment</th>
                  <th className="th">Due</th>
                  <th className="th">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {overdueRows.length === 0 ? (
                  <EmptyRow colSpan={3} message="No overdue maintenance." />
                ) : (
                  overdueRows.map((row) => (
                    <tr key={row.maintenance_id}>
                      <td className="td">
                        <p className="font-mono text-xs font-semibold">
                          {row.equipment_code}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {row.equipment_type}
                        </p>
                      </td>
                      <td className="td whitespace-nowrap text-red-600">
                        {formatDate(row.due_date)}
                      </td>
                      <td className="td max-w-[220px] text-xs text-stone-500">
                        {row.remarks}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Recent orders"
            subtitle="Latest furniture orders recorded in the system"
          />
          <div className="table-wrap">
            <table className="w-full">
              <thead className="border-b border-stone-100 bg-stone-50/60">
                <tr>
                  <th className="th">Order</th>
                  <th className="th">Customer</th>
                  <th className="th">Ordered</th>
                  <th className="th">Delivery</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recentOrders.map((order) => (
                  <tr key={order.order_id}>
                    <td className="td">
                      <p className="font-mono text-xs font-semibold">
                        {order.order_code}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {order.item_count} line item
                        {order.item_count === 1 ? "" : "s"}
                      </p>
                    </td>
                    <td className="td">{order.customer_name}</td>
                    <td className="td whitespace-nowrap">
                      {formatDate(order.order_date)}
                    </td>
                    <td className="td whitespace-nowrap">
                      {formatDate(order.requested_delivery_date)}
                    </td>
                    <td className="td">
                      <Badge tone={statusTone(order.status)}>
                        {statusLabel(order.status)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Production equipment status" />
            <ul className="divide-y divide-stone-100">
              {fleet.map((row) => (
                <li
                  key={row.availability_status}
                  className="flex items-center justify-between px-5 py-3"
                >
                  <Badge tone={statusTone(row.availability_status)} dot>
                    {statusLabel(row.availability_status)}
                  </Badge>
                  <span className="text-sm font-bold text-stone-800">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
