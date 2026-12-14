import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Finance & controlling" };

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export default async function FinancePage() {
  await requireModuleView("finance");
  const db = getDb();

  const [totals] = await db<
    Array<{
      delivered: number;
      pipeline: number;
      inventory: number;
      reserved: number;
      complaints: number;
      replacements: number;
    }>
  >`
    select
      coalesce((select sum(oi.quantity * oi.unit_price)
                from order_items oi join orders o on o.order_id = oi.order_id
                where o.status = 'delivered'), 0)::float as delivered,
      coalesce((select sum(oi.quantity * oi.unit_price)
                from order_items oi join orders o on o.order_id = oi.order_id
                where o.status in ('pending','confirmed','processing','ready')), 0)::float as pipeline,
      coalesce((select sum(quantity * unit_price) from materials), 0)::float as inventory,
      coalesce((select sum(reserved_quantity * unit_price) from materials), 0)::float as reserved,
      (select count(*)::int from complaints where status in ('open','investigating')) as complaints,
      (select count(*)::int from replacement_requests where status <> 'replaced') as replacements
  `;

  const channels = await db<
    Array<{ channel: string; orders: number; value: number }>
  >`
    select o.channel,
           count(distinct o.order_id)::int as orders,
           coalesce(sum(oi.quantity * oi.unit_price), 0)::float as value
    from orders o
    left join order_items oi on oi.order_id = o.order_id
    group by o.channel
    order by value desc
  `;

  return (
    <div className="animate-rise">
      <PageHeader
        title="Financial accounting & cost control"
        subtitle="Revenue, open pipeline, inventory valuation and quality-cost exposure computed from the transactional tables."
      />

      <DemoNotice>
        Figures are derived live from orders, stock and service records. General
        ledger postings, bank reconciliation and statutory tax filing are outside
        this prototype.
      </DemoNotice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue recognised"
          value={peso.format(totals.delivered)}
          hint="Delivered orders, issued goods"
          tone="green"
        />
        <StatCard
          label="Open pipeline"
          value={peso.format(totals.pipeline)}
          hint="Pending, confirmed, processing and ready"
          tone="blue"
        />
        <StatCard
          label="Inventory valuation"
          value={peso.format(totals.inventory)}
          hint={`${peso.format(totals.reserved)} committed to orders`}
          tone="violet"
        />
        <StatCard
          label="Quality exposure"
          value={`${totals.complaints + totals.replacements}`}
          hint="Open complaints plus replacements in flight"
          tone="amber"
        />
      </div>

      <div className="mt-6 card">
        <div className="border-b border-stone-100 px-5 py-4">
          <h2 className="text-sm font-bold text-stone-800">
            Order value by channel
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Where the revenue is coming from across showroom, telephone, social
            and corporate accounts.
          </p>
        </div>
        <div className="table-wrap">
          <table className="w-full">
            <thead className="border-b border-stone-100 bg-stone-50/60">
              <tr>
                <th className="th">Channel</th>
                <th className="th">Orders</th>
                <th className="th">Order value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {channels.map((row) => (
                <tr key={row.channel}>
                  <td className="td capitalize">{row.channel}</td>
                  <td className="td">{row.orders}</td>
                  <td className="td font-semibold">{peso.format(row.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
