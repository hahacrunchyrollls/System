import type { ReactNode } from "react";
import type { Tone } from "@/lib/utils";

export function Badge({
  tone = "slate",
  children,
  dot = false,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
}) {
  // Status is shown as a flat label with a short vertical accent bar. `dot` is
  // still accepted for the callers that pass it; the bar already carries the
  // tone, so a separate dot would only duplicate it.
  void dot;
  return (
    <span className={`chip chip-${tone}`}>
      <span className="chip-mark" aria-hidden="true" />
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
      <div>
        <h2 className="text-sm font-bold text-stone-800">{title}</h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  meta,
}: {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[11px] font-bold tracking-[0.2em] text-brand-600 uppercase">
          CoreSync · Furniture Operations
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-900">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 max-w-3xl text-sm text-stone-500">{subtitle}</p>
        ) : null}
      </div>
      {meta}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "slate",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: Tone;
}) {
  const dot: Record<Tone, string> = {
    green: "bg-emerald-500",
    red: "bg-red-500",
    amber: "bg-amber-500",
    blue: "bg-sky-500",
    slate: "bg-stone-400",
    violet: "bg-violet-500",
    orange: "bg-orange-500",
  };
  return (
    <div className="card stat-card relative overflow-hidden p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
          {label}
        </p>
        <span className={`h-2 w-2 shrink-0 rounded-full ${dot[tone]}`} />
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight text-stone-900">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}

export function EmptyRow({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-stone-400">
        {message}
      </td>
    </tr>
  );
}

export function DemoNotice({ children }: { children: ReactNode }) {
  return (
    <div className="mb-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
      <span className="mt-0.5 font-bold">i</span>
      <p>{children}</p>
    </div>
  );
}
