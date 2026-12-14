import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "./password";

const globalForDb = globalThis as unknown as {
  __buildcoreDb?: InstanceType<typeof Database>;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name     TEXT NOT NULL,
  username      TEXT COLLATE NOCASE NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS locations (
  location_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  facility_name TEXT NOT NULL,
  storage_area  TEXT NOT NULL,
  location_code TEXT COLLATE NOCASE NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS materials (
  material_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code     TEXT COLLATE NOCASE NOT NULL UNIQUE,
  description   TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT '',
  unit          TEXT NOT NULL,
  quantity      REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reorder_level REAL NOT NULL DEFAULT 0,
  location_id   INTEGER NOT NULL REFERENCES locations(location_id),
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  customer_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name  TEXT NOT NULL,
  contact_details TEXT NOT NULL DEFAULT '',
  customer_type  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS orders (
  order_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code    TEXT COLLATE NOCASE NOT NULL UNIQUE,
  customer_id   INTEGER NOT NULL REFERENCES customers(customer_id),
  order_date    TEXT NOT NULL,
  requested_delivery_date TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',
  remarks       TEXT NOT NULL DEFAULT '',
  created_by    INTEGER REFERENCES users(user_id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  material_id   INTEGER NOT NULL REFERENCES materials(material_id),
  quantity      REAL NOT NULL CHECK (quantity > 0),
  unit          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_name  TEXT NOT NULL,
  contact_details TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS purchase_requests (
  request_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id   INTEGER NOT NULL REFERENCES materials(material_id),
  requested_quantity REAL NOT NULL CHECK (requested_quantity > 0),
  reason        TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending',
  requested_by  INTEGER REFERENCES users(user_id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  po_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  po_code    TEXT COLLATE NOCASE NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(supplier_id),
  request_id  INTEGER REFERENCES purchase_requests(request_id),
  order_date  TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'draft',
  remarks     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS receivings (
  receiving_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  receiving_code TEXT COLLATE NOCASE NOT NULL UNIQUE,
  po_id          INTEGER REFERENCES purchase_orders(po_id),
  supplier_id    INTEGER NOT NULL REFERENCES suppliers(supplier_id),
  material_id    INTEGER NOT NULL REFERENCES materials(material_id),
  received_quantity REAL NOT NULL CHECK (received_quantity > 0),
  unit           TEXT NOT NULL,
  location_id    INTEGER NOT NULL REFERENCES locations(location_id),
  received_date  TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'received',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inspections (
  inspection_id INTEGER PRIMARY KEY AUTOINCREMENT,
  receiving_id  INTEGER NOT NULL REFERENCES receivings(receiving_id),
  inspector_id  INTEGER REFERENCES users(user_id),
  result        TEXT NOT NULL DEFAULT 'for_review',
  remarks       TEXT NOT NULL DEFAULT '',
  inspection_date TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS equipment (
  equipment_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  equipment_code TEXT COLLATE NOCASE NOT NULL UNIQUE,
  equipment_type TEXT NOT NULL,
  condition_status TEXT NOT NULL DEFAULT 'good',
  availability_status TEXT NOT NULL DEFAULT 'available',
  remarks        TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS employees (
  employee_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_code TEXT COLLATE NOCASE NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  qualification TEXT NOT NULL,
  availability_status TEXT NOT NULL DEFAULT 'available'
);

CREATE TABLE IF NOT EXISTS reservations (
  reservation_id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_code TEXT COLLATE NOCASE NOT NULL UNIQUE,
  customer_id   INTEGER NOT NULL REFERENCES customers(customer_id),
  equipment_id  INTEGER NOT NULL REFERENCES equipment(equipment_id),
  operator_id   INTEGER REFERENCES employees(employee_id),
  start_date    TEXT NOT NULL,
  end_date      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'confirmed',
  created_by    INTEGER REFERENCES users(user_id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS maintenance (
  maintenance_id INTEGER PRIMARY KEY AUTOINCREMENT,
  equipment_id   INTEGER NOT NULL REFERENCES equipment(equipment_id),
  due_date       TEXT NOT NULL,
  work_date      TEXT,
  status         TEXT NOT NULL DEFAULT 'scheduled',
  remarks        TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaints (
  complaint_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id    INTEGER NOT NULL REFERENCES customers(customer_id),
  order_id       INTEGER REFERENCES orders(order_id),
  complaint_type TEXT NOT NULL,
  details        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS replacement_requests (
  replacement_id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id   INTEGER REFERENCES complaints(complaint_id),
  order_id       INTEGER NOT NULL REFERENCES orders(order_id),
  reason         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending_verification',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_materials_status ON materials(status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_reservations_equipment ON reservations(equipment_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_equipment ON maintenance(equipment_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
`;

function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isoNow(offsetDays = 0): string {
  return `${isoDate(offsetDays)} ${new Date().toISOString().slice(11, 19)}`;
}

function migrate(db: InstanceType<typeof Database>) {
  db.exec(SCHEMA);
}

function seedIfEmpty(db: InstanceType<typeof Database>) {
  const userCount = db
    .prepare("SELECT COUNT(*) AS count FROM users")
    .get() as { count: number };
  if (userCount.count > 0) return;

  const seed = db.transaction(() => {
    // ---------------------------------------------------------------- users
    const insertUser = db.prepare(
      "INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)",
    );
    const users: Array<[string, string, string, string]> = [
      ["Ana Reyes", "admin", "Admin@123", "administrator"],
      ["Marco Dela Cruz", "sales", "Sales@123", "sales"],
      ["Liza Santos", "warehouse", "Warehouse@123", "warehouse"],
      ["Paolo Garcia", "procurement", "Procurement@123", "procurement"],
      ["Grace Lim", "quality", "Quality@123", "quality"],
      ["Rico Mercado", "rental", "Rental@123", "rental"],
      ["Nico Tan", "maintenance", "Maintenance@123", "maintenance"],
      ["Bea Ong", "hr", "Hr@123", "hr"],
      ["Jessa Cruz", "service", "Service@123", "customer_service"],
      ["Victor Uy", "manager", "Manager@123", "management"],
    ];
    for (const [name, username, password, role] of users) {
      insertUser.run(name, username, hashPassword(password), role);
    }

    const userId = (username: string) =>
      (
        db.prepare("SELECT user_id FROM users WHERE username = ?").get(username) as {
          user_id: number;
        }
      ).user_id;

    // ------------------------------------------------------------ locations
    const insertLocation = db.prepare(
      "INSERT INTO locations (facility_name, storage_area, location_code) VALUES (?, ?, ?)",
    );
    const locations: Array<[string, string, string]> = [
      ["North Warehouse", "Indoor Area A", "WH-N-A"],
      ["Central Depot", "Indoor Area B", "WH-C-B"],
      ["South Yard", "Outdoor Storage", "WH-S-Y"],
    ];
    locations.forEach((loc) => insertLocation.run(...loc));

    // ------------------------------------------------------------ materials
    const insertMaterial = db.prepare(
      `INSERT INTO materials
         (item_code, description, category, unit, quantity, reorder_level, location_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
    );
    const materials: Array<[string, string, string, string, number, number, number]> = [
      ["MAT-001", "Portland Cement 40 kg", "Cement", "bag", 320, 100, 1],
      ["MAT-002", "Deformed Steel Bar 10 mm", "Steel", "length", 850, 200, 3],
      ["MAT-003", "PVC Pipe 2 in", "Plumbing", "piece", 140, 50, 1],
      ["MAT-004", "THHN Wire #12", "Electrical", "roll", 60, 25, 2],
      ["MAT-005", "Safety Helmet", "Safety Equipment", "piece", 95, 30, 2],
      ["MAT-006", "Hollow Blocks 4 in", "Masonry", "piece", 1200, 300, 3],
      ["MAT-007", "Plywood 3/4 in", "Wood", "sheet", 75, 20, 1],
      ["MAT-008", "Gravel 1 in", "Aggregates", "cubic meter", 18, 10, 3],
      ["MAT-009", "Washed Sand", "Aggregates", "cubic meter", 22, 10, 3],
      ["MAT-010", "Excavator Bucket Teeth", "Machinery Parts", "set", 12, 5, 1],
      ["MAT-011", "Forklift Hydraulic Hose", "Machinery Parts", "piece", 3, 4, 2],
      ["MAT-012", "Generator Fuel Filter", "Machinery Parts", "piece", 24, 10, 2],
    ];
    materials.forEach((m) => insertMaterial.run(...m));

    const materialId = (code: string) =>
      (
        db.prepare("SELECT material_id FROM materials WHERE item_code = ?").get(code) as {
          material_id: number;
        }
      ).material_id;

    // ------------------------------------------------------------ customers
    const insertCustomer = db.prepare(
      "INSERT INTO customers (customer_name, contact_details, customer_type) VALUES (?, ?, ?)",
    );
    const customers: Array<[string, string, string]> = [
      ["ABC Construction Corp.", "(034) 433-1120", "contractor"],
      ["Metro Hardware Supply", "(034) 434-2211", "retailer"],
      ["Sunrise Realty Developers", "(034) 435-8890", "developer"],
      ["Prime Engineering Works", "(034) 436-1145", "engineering firm"],
      ["Negros Infrastructure Office", "(034) 437-2200", "government"],
    ];
    customers.forEach((c) => insertCustomer.run(...c));

    // ------------------------------------------------------------ suppliers
    const insertSupplier = db.prepare(
      "INSERT INTO suppliers (supplier_name, contact_details) VALUES (?, ?)",
    );
    const suppliers: Array<[string, string]> = [
      ["Visayas Cement Traders", "(034) 450-1188"],
      ["Negros Steel Works", "(034) 451-2244"],
      ["Metro Industrial Parts", "(034) 452-9931"],
    ];
    suppliers.forEach((s) => insertSupplier.run(...s));

    // --------------------------------------------------------------- orders
    const insertOrder = db.prepare(
      `INSERT INTO orders
         (order_code, customer_id, order_date, requested_delivery_date, status, remarks, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertOrderItem = db.prepare(
      "INSERT INTO order_items (order_id, material_id, quantity, unit) VALUES (?, ?, ?, ?)",
    );
    type OrderSeed = {
      code: string;
      customer: number;
      ordered: number;
      delivery: number;
      status: string;
      remarks: string;
      items: Array<[string, number]>;
    };
    const orders: OrderSeed[] = [
      {
        code: "ORD-1001",
        customer: 1,
        ordered: -12,
        delivery: -5,
        status: "pending",
        remarks: "Site B foundation materials",
        items: [
          ["MAT-001", 120],
          ["MAT-002", 200],
        ],
      },
      {
        code: "ORD-1002",
        customer: 2,
        ordered: -7,
        delivery: -2,
        status: "processing",
        remarks: "Hardware replenishment",
        items: [["MAT-004", 12]],
      },
      {
        code: "ORD-1003",
        customer: 3,
        ordered: -3,
        delivery: 1,
        status: "ready",
        remarks: "Showroom fit-out",
        items: [
          ["MAT-007", 25],
          ["MAT-003", 40],
        ],
      },
      {
        code: "ORD-1004",
        customer: 4,
        ordered: -20,
        delivery: -10,
        status: "delivered",
        remarks: "Completed delivery",
        items: [["MAT-006", 500]],
      },
      {
        code: "ORD-1005",
        customer: 5,
        ordered: -9,
        delivery: -3,
        status: "delivered",
        remarks: "Government drainage project",
        items: [
          ["MAT-008", 6],
          ["MAT-009", 8],
        ],
      },
      {
        code: "ORD-1006",
        customer: 2,
        ordered: -1,
        delivery: 3,
        status: "pending",
        remarks: "Awaiting customer confirmation",
        items: [["MAT-005", 30]],
      },
    ];
    for (const o of orders) {
      const result = insertOrder.run(
        o.code,
        o.customer,
        isoDate(o.ordered),
        isoDate(o.delivery),
        o.status,
        o.remarks,
        userId("sales"),
      );
      for (const [code, qty] of o.items) {
        const mat = db
          .prepare("SELECT material_id, unit FROM materials WHERE item_code = ?")
          .get(code) as { material_id: number; unit: string };
        insertOrderItem.run(result.lastInsertRowid as number, mat.material_id, qty, mat.unit);
      }
    }

    // -------------------------------------------------------------- purchase
    const insertRequest = db.prepare(
      `INSERT INTO purchase_requests
         (material_id, requested_quantity, reason, status, requested_by)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const req1 = insertRequest.run(
      materialId("MAT-010"),
      20,
      "Bucket teeth below reorder level",
      "approved",
      userId("warehouse"),
    ).lastInsertRowid as number;
    const req2 = insertRequest.run(
      materialId("MAT-011"),
      15,
      "Replacement part shortage",
      "pending",
      userId("warehouse"),
    ).lastInsertRowid as number;
    insertRequest.run(
      materialId("MAT-009"),
      30,
      "Aggregate replenishment for pending orders",
      "approved",
      userId("warehouse"),
    );

    const insertPo = db.prepare(
      `INSERT INTO purchase_orders
         (po_code, supplier_id, request_id, order_date, status, remarks)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const po1 = insertPo.run(
      "PO-2001",
      3,
      req1,
      isoDate(-4),
      "approved",
      "Bucket teeth replacement order",
    ).lastInsertRowid as number;
    insertPo.run(
      "PO-2002",
      2,
      req2,
      isoDate(-1),
      "draft",
      "Awaiting supplier confirmation",
    );

    // ------------------------------------------------------------- receiving
    const insertReceiving = db.prepare(
      `INSERT INTO receivings
         (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const rec1 = insertReceiving.run(
      "RCV-3001",
      po1,
      3,
      materialId("MAT-010"),
      20,
      "set",
      1,
      isoDate(-2),
      "received",
    ).lastInsertRowid as number;
    const rec2 = insertReceiving.run(
      "RCV-3002",
      null,
      2,
      materialId("MAT-002"),
      150,
      "length",
      3,
      isoDate(-1),
      "received",
    ).lastInsertRowid as number;

    // ------------------------------------------------------------ inspections
    const insertInspection = db.prepare(
      `INSERT INTO inspections
         (receiving_id, inspector_id, result, remarks, inspection_date)
       VALUES (?, ?, ?, ?, ?)`,
    );
    insertInspection.run(
      rec1,
      userId("quality"),
      "accepted",
      "Quantity and dimensions match the purchase specification.",
      isoDate(-2),
    );
    insertInspection.run(
      rec2,
      userId("quality"),
      "for_review",
      "Two bundles show surface rust; supplier was notified.",
      isoDate(-1),
    );

    // ------------------------------------------------------------- equipment
    const insertEquipment = db.prepare(
      `INSERT INTO equipment
         (equipment_code, equipment_type, condition_status, availability_status, remarks)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const equipment: Array<[string, string, string, string, string]> = [
      ["EQ-001", "Excavator E-35", "good", "reserved", "Reserved by Metro Hardware"],
      ["EQ-002", "Excavator E-50", "needs_repair", "under_maintenance", "Hydraulic leak reported"],
      ["EQ-003", "Forklift F-25", "good", "reserved", "Reserved by ABC Construction"],
      ["EQ-004", "Forklift F-30", "good", "available", "Cleared for rental"],
      ["EQ-005", "Generator G-100", "good", "available", "Cleared for rental"],
      ["EQ-006", "Compactor C-10", "inspection_pending", "awaiting_inspection", "Post-rental inspection pending"],
      ["EQ-007", "Lifting Equipment LE-40", "good", "available", "Returned and cleared"],
      ["EQ-008", "Generator G-200", "needs_repair", "under_maintenance", "Fuel system repair ongoing"],
    ];
    equipment.forEach((e) => insertEquipment.run(...e));
    const equipmentId = (code: string) =>
      (
        db.prepare("SELECT equipment_id FROM equipment WHERE equipment_code = ?").get(code) as {
          equipment_id: number;
        }
      ).equipment_id;

    // ------------------------------------------------------------- employees
    const insertEmployee = db.prepare(
      "INSERT INTO employees (employee_code, name, qualification, availability_status) VALUES (?, ?, ?, ?)",
    );
    const employees: Array<[string, string, string, string]> = [
      ["EMP-001", "Ramon Dela Cruz", "Heavy Equipment Operator", "available"],
      ["EMP-002", "Joselito Santos", "Heavy Equipment Operator", "on_leave"],
      ["EMP-003", "Maria Lopez", "Forklift Operator", "available"],
      ["EMP-004", "Carlo Reyes", "Forklift Operator", "available"],
      ["EMP-005", "Elena Villanueva", "Lifting Equipment Operator", "available"],
      ["EMP-006", "Edgar Ramos", "Heavy Equipment Operator", "available"],
    ];
    employees.forEach((e) => insertEmployee.run(...e));
    const employeeId = (code: string) =>
      (
        db.prepare("SELECT employee_id FROM employees WHERE employee_code = ?").get(code) as {
          employee_id: number;
        }
      ).employee_id;

    // ------------------------------------------------------------ reservations
    const insertReservation = db.prepare(
      `INSERT INTO reservations
         (reservation_code, customer_id, equipment_id, operator_id, start_date, end_date, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insertReservation.run(
      "RES-4001",
      1,
      equipmentId("EQ-003"),
      employeeId("EMP-003"),
      isoDate(5),
      isoDate(7),
      "confirmed",
      userId("rental"),
    );
    insertReservation.run(
      "RES-4002",
      2,
      equipmentId("EQ-001"),
      employeeId("EMP-001"),
      isoDate(2),
      isoDate(4),
      "confirmed",
      userId("rental"),
    );
    insertReservation.run(
      "RES-4003",
      4,
      equipmentId("EQ-005"),
      null,
      isoDate(9),
      isoDate(11),
      "rescheduled",
      userId("rental"),
    );
    insertReservation.run(
      "RES-4004",
      5,
      equipmentId("EQ-007"),
      employeeId("EMP-005"),
      isoDate(-10),
      isoDate(-5),
      "returned",
      userId("rental"),
    );

    // ------------------------------------------------------------- maintenance
    const insertMaintenance = db.prepare(
      `INSERT INTO maintenance (equipment_id, due_date, work_date, status, remarks)
       VALUES (?, ?, ?, ?, ?)`,
    );
    insertMaintenance.run(
      equipmentId("EQ-002"),
      isoDate(-6),
      null,
      "overdue",
      "Hydraulic hose replacement awaiting parts",
    );
    insertMaintenance.run(
      equipmentId("EQ-008"),
      isoDate(-2),
      null,
      "overdue",
      "Fuel system diagnostics and repair",
    );
    insertMaintenance.run(
      equipmentId("EQ-006"),
      isoDate(3),
      null,
      "scheduled",
      "Post-rental condition inspection",
    );
    insertMaintenance.run(
      equipmentId("EQ-005"),
      isoDate(10),
      null,
      "scheduled",
      "Preventive maintenance — 250 hour service",
    );
    insertMaintenance.run(
      equipmentId("EQ-007"),
      isoDate(-14),
      isoDate(-13),
      "completed",
      "Routine inspection completed",
    );

    // ------------------------------------------------------------- complaints
    const insertComplaint = db.prepare(
      `INSERT INTO complaints (customer_id, order_id, complaint_type, details, status)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const complaint1 = insertComplaint.run(
      1,
      1,
      "Delivery delay",
      "Materials arrived after the agreed delivery date.",
      "open",
    ).lastInsertRowid as number;
    const complaint2 = insertComplaint.run(
      2,
      2,
      "Material quality",
      "Wire rolls show inconsistent packaging; customer requests replacement.",
      "investigating",
    ).lastInsertRowid as number;
    const complaint3 = insertComplaint.run(
      4,
      4,
      "Delivery concern",
      "Short delivery on hollow blocks; receiving record needs verification.",
      "resolved",
    ).lastInsertRowid as number;

    const insertReplacement = db.prepare(
      `INSERT INTO replacement_requests (complaint_id, order_id, reason, status)
       VALUES (?, ?, ?, ?)`,
    );
    insertReplacement.run(
      complaint2,
      2,
      "Damaged packaging on several wire rolls",
      "pending_verification",
    );
    insertReplacement.run(
      complaint1,
      1,
      "Delivery delay caused site work stoppage",
      "pending_verification",
    );
    insertReplacement.run(
      complaint3,
      4,
      "Missing 40 hollow blocks from the delivery",
      "verified",
    );
  });

  seed();
}

export function getDb(): InstanceType<typeof Database> {
  if (globalForDb.__buildcoreDb) return globalForDb.__buildcoreDb;

  const dbPath =
    process.env.BUILDCORE_DB_PATH ??
    path.join(process.cwd(), "data", "buildcore.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  seedIfEmpty(db);
  globalForDb.__buildcoreDb = db;
  return db;
}
