export type Tone =
  | "green"
  | "red"
  | "amber"
  | "blue"
  | "slate"
  | "violet"
  | "orange";

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  // materials / users
  active: { label: "Active", tone: "green" },
  inactive: { label: "Inactive", tone: "slate" },
  // orders
  pending: { label: "Pending", tone: "amber" },
  confirmed: { label: "Confirmed", tone: "blue" },
  processing: { label: "Processing", tone: "blue" },
  ready: { label: "Ready for dispatch", tone: "violet" },
  delivered: { label: "Delivered", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
  // receiving
  received: { label: "Received", tone: "blue" },
  // inspections
  accepted: { label: "Accepted", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
  for_review: { label: "For review", tone: "amber" },
  // purchase
  draft: { label: "Draft", tone: "slate" },
  approved: { label: "Approved", tone: "blue" },
  ordered: { label: "Ordered", tone: "violet" },
  completed: { label: "Completed", tone: "green" },
  // reservations
  reserved: { label: "Reserved", tone: "blue" },
  rented: { label: "Rented out", tone: "violet" },
  returned: { label: "Returned", tone: "green" },
  rescheduled: { label: "Rescheduled", tone: "amber" },
  // maintenance
  scheduled: { label: "Scheduled", tone: "blue" },
  in_progress: { label: "In progress", tone: "amber" },
  overdue: { label: "Overdue", tone: "red" },
  // equipment availability
  available: { label: "Available", tone: "green" },
  under_maintenance: { label: "Under maintenance", tone: "red" },
  awaiting_inspection: { label: "Awaiting inspection", tone: "amber" },
  unavailable: { label: "Unavailable", tone: "slate" },
  // employee availability
  on_leave: { label: "On leave", tone: "amber" },
  // service
  open: { label: "Open", tone: "amber" },
  investigating: { label: "Investigating", tone: "blue" },
  resolved: { label: "Resolved", tone: "green" },
  closed: { label: "Closed", tone: "slate" },
  pending_verification: { label: "Pending verification", tone: "amber" },
  verified: { label: "Verified", tone: "blue" },
  replaced: { label: "Replaced", tone: "green" },
  // equipment condition
  good: { label: "Good", tone: "green" },
  needs_repair: { label: "Needs repair", tone: "red" },
  inspection_pending: { label: "Inspection pending", tone: "amber" },
};

export function statusLabel(status: string): string {
  return STATUS_META[status]?.label ?? status.replaceAll("_", " ");
}

export function statusTone(status: string): Tone {
  return STATUS_META[status]?.tone ?? "slate";
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";

  // A plain YYYY-MM-DD is a calendar date. Parse it into local components so
  // the shown day never shifts with the server's timezone.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const calendar = new Date(year, month - 1, day);
    return new Intl.DateTimeFormat("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(calendar);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatQty(value: number, unit?: string): string {
  const formatted = new Intl.NumberFormat("en-PH", {
    maximumFractionDigits: 2,
  }).format(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

export function isPastDate(value: string | Date): boolean {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getTime() < today.getTime();
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
