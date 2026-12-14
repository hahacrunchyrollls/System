/**
 * Schema for the Supabase (Postgres) database.
 *
 * This mirrors src/lib/db.ts SQLite schema table for table. The differences
 * are the ones Postgres needs: SERIAL for the auto keys, timestamptz defaults
 * instead of datetime('now'), CITEXT-style case-insensitive uniqueness via
 * lower() functional indexes, and REAL -> DOUBLE PRECISION.
 *
 * Run it with:
 *   psql "$SUPABASE_DB_URL" -f supabase/schema.sql
 * or paste it into the Supabase SQL editor.
 */

create table if not exists users (
  user_id       serial primary key,
  full_name     text not null,
  username      text not null unique,
  password_hash text not null,
  role          text not null,
  status        text not null default 'active',
  created_at    timestamptz not null default now()
);
create unique index if not exists users_username_lower on users (lower(username));

create table if not exists locations (
  location_id   serial primary key,
  facility_name text not null,
  storage_area  text not null,
  location_code text not null unique
);
create unique index if not exists locations_code_lower on locations (lower(location_code));

create table if not exists materials (
  material_id   serial primary key,
  item_code     text not null unique,
  description   text not null,
  category      text not null default '',
  unit          text not null,
  quantity      double precision not null default 0 check (quantity >= 0),
  reorder_level double precision not null default 0,
  location_id   integer not null references locations(location_id),
  status        text not null default 'active',
  kind          text not null default 'component',
  design        text not null default '',
  color         text not null default '',
  size          text not null default '',
  finish        text not null default '',
  reserved_quantity double precision not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists materials_item_code_lower on materials (lower(item_code));

create table if not exists customers (
  customer_id     serial primary key,
  customer_name   text not null,
  contact_details text not null default '',
  customer_type   text not null default '',
  email           text not null default '',
  address         text not null default '',
  status          text not null default 'active'
);

create table if not exists orders (
  order_id                serial primary key,
  order_code              text not null unique,
  customer_id             integer not null references customers(customer_id),
  order_date              date not null,
  requested_delivery_date date not null,
  status                  text not null default 'pending',
  channel                 text not null default 'showroom',
  remarks                 text not null default '',
  created_by              integer references users(user_id),
  created_at              timestamptz not null default now()
);
create unique index if not exists orders_code_lower on orders (lower(order_code));

create table if not exists order_items (
  order_item_id serial primary key,
  order_id      integer not null references orders(order_id) on delete cascade,
  material_id   integer not null references materials(material_id),
  quantity      double precision not null check (quantity > 0),
  unit          text not null
);

create table if not exists suppliers (
  supplier_id     serial primary key,
  supplier_name   text not null,
  contact_details text not null default ''
);

create table if not exists purchase_requests (
  request_id         serial primary key,
  material_id        integer not null references materials(material_id),
  requested_quantity double precision not null check (requested_quantity > 0),
  reason             text not null default '',
  status             text not null default 'pending',
  requested_by       integer references users(user_id),
  created_at         timestamptz not null default now()
);

create table if not exists purchase_orders (
  po_id       serial primary key,
  po_code     text not null unique,
  supplier_id integer not null references suppliers(supplier_id),
  request_id  integer references purchase_requests(request_id),
  order_date  date not null,
  status      text not null default 'draft',
  remarks     text not null default ''
);
create unique index if not exists purchase_orders_code_lower on purchase_orders (lower(po_code));

create table if not exists receivings (
  receiving_id      serial primary key,
  receiving_code    text not null unique,
  po_id             integer references purchase_orders(po_id),
  supplier_id       integer not null references suppliers(supplier_id),
  material_id       integer not null references materials(material_id),
  received_quantity double precision not null check (received_quantity > 0),
  unit              text not null,
  location_id       integer not null references locations(location_id),
  received_date     date not null,
  status            text not null default 'received',
  created_at        timestamptz not null default now()
);
create unique index if not exists receivings_code_lower on receivings (lower(receiving_code));

create table if not exists inspections (
  inspection_id   serial primary key,
  receiving_id    integer not null references receivings(receiving_id),
  inspector_id    integer references users(user_id),
  result          text not null default 'for_review',
  remarks         text not null default '',
  inspection_date date not null,
  created_at      timestamptz not null default now()
);

create table if not exists equipment (
  equipment_id        serial primary key,
  equipment_code      text not null unique,
  equipment_type      text not null,
  condition_status    text not null default 'good',
  availability_status text not null default 'available',
  remarks             text not null default ''
);
create unique index if not exists equipment_code_lower on equipment (lower(equipment_code));

create table if not exists employees (
  employee_id         serial primary key,
  employee_code       text not null unique,
  name                text not null,
  qualification       text not null,
  availability_status text not null default 'available'
);
create unique index if not exists employees_code_lower on employees (lower(employee_code));

create table if not exists reservations (
  reservation_id   serial primary key,
  reservation_code text not null unique,
  customer_id      integer not null references customers(customer_id),
  equipment_id     integer not null references equipment(equipment_id),
  operator_id      integer references employees(employee_id),
  start_date       date not null,
  end_date         date not null,
  status           text not null default 'confirmed',
  created_by       integer references users(user_id),
  created_at       timestamptz not null default now()
);
create unique index if not exists reservations_code_lower on reservations (lower(reservation_code));

create table if not exists maintenance (
  maintenance_id serial primary key,
  equipment_id   integer not null references equipment(equipment_id),
  due_date       date not null,
  work_date      date,
  status         text not null default 'scheduled',
  remarks        text not null default '',
  created_at     timestamptz not null default now()
);

create table if not exists complaints (
  complaint_id   serial primary key,
  customer_id    integer not null references customers(customer_id),
  order_id       integer references orders(order_id),
  complaint_type text not null,
  details        text not null,
  status         text not null default 'open',
  created_at     timestamptz not null default now()
);

create table if not exists replacement_requests (
  replacement_id serial primary key,
  complaint_id   integer references complaints(complaint_id),
  order_id       integer not null references orders(order_id),
  reason         text not null,
  status         text not null default 'pending_verification',
  created_at     timestamptz not null default now()
);

create table if not exists bom_items (
  bom_item_id  serial primary key,
  product_id   integer not null references materials(material_id) on delete cascade,
  component_id integer not null references materials(material_id),
  quantity     double precision not null check (quantity > 0),
  unique (product_id, component_id)
);

create table if not exists finance_entries (
  entry_id    serial primary key,
  entry_date  date not null default current_date,
  entry_type  text not null check (entry_type in ('income', 'expense')),
  category    text not null default '',
  description text not null,
  amount      double precision not null check (amount > 0),
  status      text not null default 'posted' check (status in ('posted', 'void')),
  created_by  integer references users(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_finance_entries_date on finance_entries(entry_date desc);

create index if not exists idx_materials_status on materials(status);
create index if not exists idx_materials_kind on materials(kind);
create index if not exists idx_bom_product on bom_items(product_id);
create index if not exists idx_orders_status on orders(status);
create index if not exists idx_reservations_equipment on reservations(equipment_id);
create index if not exists idx_maintenance_equipment on maintenance(equipment_id);
create index if not exists idx_order_items_order on order_items(order_id);
