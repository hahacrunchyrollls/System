export type SessionUser = {
  user_id: number;
  full_name: string;
  username: string;
  role: string;
  status: string;
};

export type Material = {
  material_id: number;
  item_code: string;
  description: string;
  category: string;
  unit: string;
  quantity: number;
  reorder_level: number;
  status: string;
  location_id: number;
  location_code: string;
  facility_name: string;
  storage_area: string;
  kind?: "product" | "component";
  design?: string;
  color?: string;
  size?: string;
  finish?: string;
  reserved_quantity?: number;
};

export type Customer = {
  customer_id: number;
  customer_name: string;
  contact_details: string;
  customer_type: string;
  email: string;
  address: string;
  status: string;
};

export type CustomerOption = {
  customer_id: number;
  customer_name: string;
  customer_type: string;
};

export type Location = {
  location_id: number;
  facility_name: string;
  storage_area: string;
  location_code: string;
};

export type OrderRow = {
  order_id: number;
  order_code: string;
  order_date: string | Date;
  requested_delivery_date: string | Date;
  status: string;
  channel: string;
  remarks: string;
  customer_name: string;
  customer_type?: string | null;
  created_by_name?: string | null;
  item_count: number;
  total_quantity: number;
};

export type OrderLine = {
  order_id: number;
  material_id: number;
  item_code: string;
  description: string;
  design: string;
  color: string;
  size: string;
  finish: string;
  quantity: number;
  unit: string;
  unit_price: number;
};

export type Equipment = {
  equipment_id: number;
  equipment_code: string;
  equipment_type: string;
  condition_status: string;
  availability_status: string;
  remarks: string;
};

export type ReservationRow = {
  reservation_id: number;
  reservation_code: string;
  customer_name: string;
  equipment_code: string;
  equipment_type: string;
  operator_name: string;
  start_date: string | Date;
  end_date: string | Date;
  status: string;
};

export type Employee = {
  employee_id: number;
  employee_code: string;
  name: string;
  qualification: string;
  availability_status: string;
};

export type FormState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
};

export const EMPTY_FORM_STATE: FormState = { ok: false };
