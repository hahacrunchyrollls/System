export type Role =
  | "administrator"
  | "sales"
  | "warehouse"
  | "procurement"
  | "quality"
  | "rental"
  | "maintenance"
  | "hr"
  | "customer_service"
  | "management"
  | "finance";

export const ROLES: { value: Role; label: string; description: string }[] = [
  {
    value: "administrator",
    label: "System Administrator",
    description: "Accounts, roles, master data and full system access",
  },
  {
    value: "sales",
    label: "Sales User",
    description: "Customer furniture orders, availability checks and delivery status",
  },
  {
    value: "warehouse",
    label: "Warehouse User",
    description: "Inventory records, storage locations and stock movements",
  },
  {
    value: "procurement",
    label: "Procurement User",
    description: "Suppliers, purchase requests and purchase orders",
  },
  {
    value: "quality",
    label: "Quality Inspector",
    description: "Incoming material and component inspection and nonconformance records",
  },
  {
    value: "rental",
    label: "Dispatch Coordinator",
    description: "Delivery and installation scheduling with fleet and crew readiness",
  },
  {
    value: "maintenance",
    label: "Maintenance User",
    description: "Preventive maintenance and production equipment condition status",
  },
  {
    value: "hr",
    label: "HR User",
    description: "Employee profiles, workshop qualifications and availability",
  },
  {
    value: "customer_service",
    label: "Customer Service User",
    description: "Complaints, replacement requests and linked transaction details",
  },
  {
    value: "management",
    label: "Management User",
    description: "Summary dashboards and operational reports (read-only)",
  },
  {
    value: "finance",
    label: "Finance & Accounting",
    description: "Billing, payables, inventory valuation and branch cost control",
  },
];

export const ROLE_LABELS: Record<Role, string> = Object.fromEntries(
  ROLES.map((role) => [role.value, role.label]),
) as Record<Role, string>;

export type ModuleKey =
  | "dashboard"
  | "orders"
  | "customers"
  | "inventory"
  | "procurement"
  | "receiving"
  | "rental"
  | "maintenance"
  | "employees"
  | "service"
  | "users"
  | "finance";

type Access = { view: Role[]; edit: Role[] };

export const ACCESS: Record<ModuleKey, Access> = {
  dashboard: {
    view: [
      "administrator",
      "sales",
      "warehouse",
      "procurement",
      "quality",
      "rental",
      "maintenance",
      "hr",
      "customer_service",
      "management",
      "finance",
    ],
    edit: [],
  },
  orders: {
    view: [
      "administrator",
      "sales",
      "warehouse",
      "procurement",
      "management",
    ],
    edit: ["administrator", "sales"],
  },
  customers: {
    view: ["administrator", "sales", "customer_service", "management"],
    edit: ["administrator", "sales", "customer_service"],
  },
  inventory: {
    view: [
      "administrator",
      "warehouse",
      "sales",
      "procurement",
      "management",
    ],
    edit: ["administrator", "warehouse"],
  },
  procurement: {
    view: ["administrator", "procurement", "management"],
    edit: ["administrator", "procurement"],
  },
  receiving: {
    view: [
      "administrator",
      "warehouse",
      "quality",
      "procurement",
      "management",
    ],
    edit: ["administrator", "warehouse", "quality"],
  },
  rental: {
    view: ["administrator", "rental", "management", "maintenance"],
    edit: ["administrator", "rental"],
  },
  maintenance: {
    view: ["administrator", "maintenance", "management", "rental"],
    edit: ["administrator", "maintenance"],
  },
  employees: {
    view: ["administrator", "hr", "management", "rental"],
    edit: ["administrator", "hr"],
  },
  service: {
    view: ["administrator", "customer_service", "sales", "management"],
    edit: ["administrator", "customer_service"],
  },
  users: {
    view: ["administrator"],
    edit: ["administrator"],
  },
  finance: {
    view: ["administrator", "finance", "management"],
    edit: ["administrator", "finance"],
  },
};

export function canView(role: string, moduleKey: ModuleKey): boolean {
  const access = ACCESS[moduleKey];
  return Boolean(access) && access.view.includes(role as Role);
}

export function canEdit(role: string, moduleKey: ModuleKey): boolean {
  const access = ACCESS[moduleKey];
  return Boolean(access) && access.edit.includes(role as Role);
}

export function isRole(value: string): value is Role {
  return ROLES.some((role) => role.value === value);
}
