import postgres from "postgres";
import { hashPassword } from "./password";

/**
 * Supabase (Postgres) access.
 *
 * The schema lives in supabase/schema.sql and is applied once per project
 * (SQL editor or `psql -f`). This module only connects, creates the demo rows
 * when the database is empty, and exposes the `sql` client.
 *
 * Every query is asynchronous because Postgres is; callers `await` the
 * tagged template it returns.
 */

type Sql = ReturnType<typeof postgres>;

const globalForDb = globalThis as unknown as {
  __coresyncSql?: Sql;
};

function connectionString(): string {
  const raw =
    process.env.SUPABASE_DB_URL ??
    process.env.DATABASE_URL ??
    "";
  if (!raw) {
    throw new Error(
      "SUPABASE_DB_URL is not set. Copy the connection string from Supabase " +
        "(Project Settings -> Database) into the environment, for example " +
        "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres",
    );
  }
  // The pooler and direct hosts both need TLS; Supabase ships a public CA.
  return raw.includes("sslmode=") ? raw : `${raw}${raw.includes("?") ? "&" : "?"}sslmode=require`;
}

export function getDb(): Sql {
  if (globalForDb.__coresyncSql) return globalForDb.__coresyncSql;

  const sql = postgres(connectionString(), {
    max: Number(process.env.SUPABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // transaction pooler (port 6543) does not support them
    types: {
      // `date` columns are calendar dates, not instants. Parsing them into a
      // JS Date shifts the day in some timezones, so keep the raw
      // YYYY-MM-DD string the app formats directly.
      date: {
        to: 1082,
        from: [1082],
        serialize: (value: string) => value,
        parse: (value: string) => value,
      },
    },
  });

  globalForDb.__coresyncSql = sql;
  return sql;
}

function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Insert the demonstration dataset when the users table is empty.
 *
 * Runs inside one transaction so a failure leaves the database clean. The
 * seed is idempotent by construction: it only runs when no account exists.
 */
export async function seedIfEmpty(sql: Sql): Promise<void> {
  const [{ count }] = await sql<[{ count: number }]>`
    select count(*)::int as count from users
  `;
  if (count > 0) return;

  await sql.begin(async (tx) => {
    // ---------------------------------------------------------------- users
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
      await tx`
        insert into users (full_name, username, password_hash, role)
        values (${name}, ${username}, ${hashPassword(password)}, ${role})
      `;
    }

    const userId = async (username: string): Promise<number> => {
      const [row] = await tx<[{ user_id: number }]>`
        select user_id from users where username = ${username}
      `;
      return row.user_id;
    };

    // ------------------------------------------------------------ locations
    const locations: Array<[string, string, string]> = [
      ["North Warehouse", "Indoor Area A", "WH-N-A"],
      ["Central Depot", "Indoor Area B", "WH-C-B"],
      ["South Yard", "Outdoor Storage", "WH-S-Y"],
    ];
    for (const [facility, area, code] of locations) {
      await tx`
        insert into locations (facility_name, storage_area, location_code)
        values (${facility}, ${area}, ${code})
      `;
    }

    // ------------------------------------------------------------ materials
    const materials: Array<[string, string, string, string, number, number, number]> = [
      ["MAT-001", "Kiln-dried Narra Board 1 in", "Hardwood", "board foot", 320, 100, 1],
      ["MAT-002", "Plywood Marine 3/4 in", "Panel", "sheet", 240, 80, 3],
      ["MAT-003", "Mahogany Veneer Sheet", "Panel", "sheet", 150, 50, 1],
      ["MAT-004", "High-density Foam 4 in", "Upholstery", "sheet", 90, 30, 2],
      ["MAT-005", "Linen Upholstery Fabric", "Upholstery", "meter", 480, 150, 2],
      ["MAT-006", "Leatherette Upholstery", "Upholstery", "meter", 260, 100, 2],
      ["MAT-007", "Stainless Steel Leg Set", "Hardware", "set", 120, 40, 1],
      ["MAT-008", "Cabinet Hinge Soft-close", "Hardware", "piece", 640, 200, 3],
      ["MAT-009", "Drawer Slide 18 in", "Hardware", "pair", 280, 90, 3],
      ["MAT-010", "Furniture Wood Stain", "Finish", "liter", 64, 24, 1],
      ["MAT-011", "Clear Polyurethane Varnish", "Finish", "liter", 18, 25, 1],
      ["MAT-012", "Table Webbing Roll", "Upholstery", "roll", 36, 12, 2],
    ];
    for (const [code, desc, category, unit, qty, reorder, location] of materials) {
      await tx`
        insert into materials
          (item_code, description, category, unit, quantity, reorder_level, location_id, status)
        values (${code}, ${desc}, ${category}, ${unit}, ${qty}, ${reorder}, ${location}, 'active')
      `;
    }

    const materialId = async (code: string): Promise<number> => {
      const [row] = await tx<[{ material_id: number }]>`
        select material_id from materials where item_code = ${code}
      `;
      return row.material_id;
    };

    // ------------------------------------------------------------ customers
    const customers: Array<[string, string, string]> = [
      ["Casa Manila Interiors", "(034) 433-1120", "interior studio"],
      ["Metro Living Furniture", "(034) 434-2211", "retailer"],
      ["Sunrise Hotel Group", "(034) 435-8890", "hospitality"],
      ["Prime Office Solutions", "(034) 436-1145", "corporate"],
      ["Negros Hotel Supplies", "(034) 437-2200", "wholesaler"],
    ];
    for (const [name, contact, type] of customers) {
      await tx`
        insert into customers (customer_name, contact_details, customer_type)
        values (${name}, ${contact}, ${type})
      `;
    }

    // ------------------------------------------------------------ suppliers
    const suppliers: Array<[string, string]> = [
      ["Cebu Hardwood Traders", "(034) 450-1188"],
      ["Negros Plywood & Veneer", "(034) 451-2244"],
      ["Metro Upholstery Supply", "(034) 452-9931"],
    ];
    for (const [name, contact] of suppliers) {
      await tx`
        insert into suppliers (supplier_name, contact_details)
        values (${name}, ${contact})
      `;
    }

    // --------------------------------------------------------------- orders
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
        remarks: "Dining set for the hotel lobby",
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
        remarks: "Retail replenishment for the branch store",
        items: [["MAT-004", 12]],
      },
      {
        code: "ORD-1003",
        customer: 3,
        ordered: -3,
        delivery: 1,
        status: "ready",
        remarks: "Showroom display set for the new wing",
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
        remarks: "Delivered and assembled on site",
        items: [["MAT-006", 500]],
      },
      {
        code: "ORD-1005",
        customer: 5,
        ordered: -9,
        delivery: -3,
        status: "delivered",
        remarks: "Corporate office workstation run",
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
        remarks: "Awaiting customer fabric confirmation",
        items: [["MAT-005", 30]],
      },
    ];
    const salesId = await userId("sales");
    for (const o of orders) {
      const [orderRow] = await tx<[{ order_id: number }]>`
        insert into orders
          (order_code, customer_id, order_date, requested_delivery_date, status, remarks, created_by)
        values (${o.code}, ${o.customer}, ${isoDate(o.ordered)}, ${isoDate(o.delivery)},
                ${o.status}, ${o.remarks}, ${salesId})
        returning order_id
      `;
      for (const [code, qty] of o.items) {
        const [mat] = await tx<[{ material_id: number; unit: string }]>`
          select material_id, unit from materials where item_code = ${code}
        `;
        await tx`
          insert into order_items (order_id, material_id, quantity, unit)
          values (${orderRow.order_id}, ${mat.material_id}, ${qty}, ${mat.unit})
        `;
      }
    }

    // -------------------------------------------------------------- purchase
    const warehouseId = await userId("warehouse");
    const [req1] = await tx<[{ request_id: number }]>`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("MAT-010")}, 20, 'Narra board stock below reorder level',
              'approved', ${warehouseId})
      returning request_id
    `;
    const [req2] = await tx<[{ request_id: number }]>`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("MAT-011")}, 15, 'Varnish shortage for the finishing line',
              'pending', ${warehouseId})
      returning request_id
    `;
    await tx`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("MAT-009")}, 30, 'Upholstery fabric replenishment for pending orders',
              'approved', ${warehouseId})
    `;

    const [po1] = await tx<[{ po_id: number }]>`
      insert into purchase_orders
        (po_code, supplier_id, request_id, order_date, status, remarks)
      values ('PO-2001', 3, ${req1.request_id}, ${isoDate(-4)}, 'approved',
              'Narra board replenishment order')
      returning po_id
    `;
    await tx`
      insert into purchase_orders
        (po_code, supplier_id, request_id, order_date, status, remarks)
      values ('PO-2002', 2, ${req2.request_id}, ${isoDate(-1)}, 'draft',
              'Awaiting fabric supplier confirmation')
    `;

    // ------------------------------------------------------------- receiving
    const [rec1] = await tx<[{ receiving_id: number }]>`
      insert into receivings
        (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
      values ('RCV-3001', ${po1.po_id}, 3, ${await materialId("MAT-010")}, 20, 'liter', 1,
              ${isoDate(-2)}, 'received')
      returning receiving_id
    `;
    const [rec2] = await tx<[{ receiving_id: number }]>`
      insert into receivings
        (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
      values ('RCV-3002', null, 2, ${await materialId("MAT-002")}, 150, 'sheet', 3,
              ${isoDate(-1)}, 'received')
      returning receiving_id
    `;

    // ------------------------------------------------------------ inspections
    const qualityId = await userId("quality");
    await tx`
      insert into inspections (receiving_id, inspector_id, result, remarks, inspection_date)
      values (${rec1.receiving_id}, ${qualityId}, 'accepted',
              'Quantity and dimensions match the purchase specification.', ${isoDate(-2)})
    `;
    await tx`
      insert into inspections (receiving_id, inspector_id, result, remarks, inspection_date)
      values (${rec2.receiving_id}, ${qualityId}, 'for_review',
              'Two veneer bundles show edge damage; supplier was notified.', ${isoDate(-1)})
    `;

    // ------------------------------------------------------------- equipment
    const equipment: Array<[string, string, string, string, string]> = [
      ["EQ-001", "CNC Router R-35", "good", "reserved", "Reserved for the hotel casework run"],
      ["EQ-002", "Panel Saw PS-50", "needs_repair", "under_maintenance", "Blade alignment reported"],
      ["EQ-003", "Spray Booth SB-25", "good", "reserved", "Reserved by Casa Manila Interiors"],
      ["EQ-004", "Edge Bander EB-30", "good", "available", "Cleared for production"],
      ["EQ-005", "Upholstery Sewing Unit US-100", "good", "available", "Cleared for production"],
      ["EQ-006", "Boring Machine BM-10", "inspection_pending", "awaiting_inspection", "Post-run inspection pending"],
      ["EQ-007", "Assembly Station AS-40", "good", "available", "Returned and cleared"],
      ["EQ-008", "Finishing Oven FO-200", "needs_repair", "under_maintenance", "Heating element replacement ongoing"],
    ];
    for (const [code, type, condition, availability, remarks] of equipment) {
      await tx`
        insert into equipment
          (equipment_code, equipment_type, condition_status, availability_status, remarks)
        values (${code}, ${type}, ${condition}, ${availability}, ${remarks})
      `;
    }

    const equipmentId = async (code: string): Promise<number> => {
      const [row] = await tx<[{ equipment_id: number }]>`
        select equipment_id from equipment where equipment_code = ${code}
      `;
      return row.equipment_id;
    };

    // ------------------------------------------------------------- employees
    const employees: Array<[string, string, string, string]> = [
      ["EMP-001", "Ramon Dela Cruz", "Furniture Machinist", "available"],
      ["EMP-002", "Joselito Santos", "Furniture Machinist", "on_leave"],
      ["EMP-003", "Maria Lopez", "Upholsterer", "available"],
      ["EMP-004", "Carlo Reyes", "Upholsterer", "available"],
      ["EMP-005", "Elena Villanueva", "Finishing Specialist", "available"],
      ["EMP-006", "Edgar Ramos", "Furniture Machinist", "available"],
    ];
    for (const [code, name, qualification, status] of employees) {
      await tx`
        insert into employees (employee_code, name, qualification, availability_status)
        values (${code}, ${name}, ${qualification}, ${status})
      `;
    }

    const employeeId = async (code: string): Promise<number> => {
      const [row] = await tx<[{ employee_id: number }]>`
        select employee_id from employees where employee_code = ${code}
      `;
      return row.employee_id;
    };

    // ------------------------------------------------------------ reservations
    const rentalId = await userId("rental");
    const reservations: Array<
      [string, number, number, number | null, number, number, string]
    > = [
      ["RES-4001", 1, await equipmentId("EQ-003"), await employeeId("EMP-003"), 5, 7, "confirmed"],
      ["RES-4002", 2, await equipmentId("EQ-001"), await employeeId("EMP-001"), 2, 4, "confirmed"],
      ["RES-4003", 4, await equipmentId("EQ-005"), null, 9, 11, "rescheduled"],
      ["RES-4004", 5, await equipmentId("EQ-007"), await employeeId("EMP-005"), -10, -5, "returned"],
    ];
    for (const [code, customer, equipmentIdValue, operator, start, end, status] of reservations) {
      await tx`
        insert into reservations
          (reservation_code, customer_id, equipment_id, operator_id, start_date, end_date, status, created_by)
        values (${code}, ${customer}, ${equipmentIdValue}, ${operator},
                ${isoDate(start)}, ${isoDate(end)}, ${status}, ${rentalId})
      `;
    }

    // ------------------------------------------------------------- maintenance
    const maintenance: Array<[number, number, number | null, string, string]> = [
      [await equipmentId("EQ-002"), -6, null, "overdue", "Blade alignment repair awaiting parts"],
      [await equipmentId("EQ-008"), -2, null, "overdue", "Heating element diagnostics and repair"],
      [await equipmentId("EQ-006"), 3, null, "scheduled", "Post-production condition inspection"],
      [await equipmentId("EQ-005"), 10, null, "scheduled", "Preventive maintenance — 250 hour service"],
      [await equipmentId("EQ-007"), -14, -13, "completed", "Routine inspection completed"],
    ];
    for (const [equipmentIdValue, due, work, status, remarks] of maintenance) {
      await tx`
        insert into maintenance (equipment_id, due_date, work_date, status, remarks)
        values (${equipmentIdValue}, ${isoDate(due)},
                ${work === null ? null : isoDate(work)}, ${status}, ${remarks})
      `;
    }

    // ------------------------------------------------------------- complaints
    const [complaint1] = await tx<[{ complaint_id: number }]>`
      insert into complaints (customer_id, order_id, complaint_type, details, status)
      values (1, 1, 'Delivery delay', 'Furniture arrived after the agreed delivery date.', 'open')
      returning complaint_id
    `;
    const [complaint2] = await tx<[{ complaint_id: number }]>`
      insert into complaints (customer_id, order_id, complaint_type, details, status)
      values (2, 2, 'Product quality',
              'Linen upholstery shows uneven dye lots; customer requests replacement.', 'investigating')
      returning complaint_id
    `;
    const [complaint3] = await tx<[{ complaint_id: number }]>`
      insert into complaints (customer_id, order_id, complaint_type, details, status)
      values (4, 4, 'Delivery concern',
              'Short delivery on dining chairs; receiving record needs verification.', 'resolved')
      returning complaint_id
    `;

    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint2.complaint_id}, 2, 'Damaged packaging on several fabric rolls', 'pending_verification')
    `;
    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint1.complaint_id}, 1, 'Delivery delay delayed the hotel opening', 'pending_verification')
    `;
    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint3.complaint_id}, 4, 'Missing four dining chairs from the delivery', 'verified')
    `;
  });
}

/**
 * Called by layouts and actions that need to be sure the demo rows exist.
 * Safe to call repeatedly; the insert only happens on an empty database.
 */
let seeded: Promise<void> | null = null;
export function ensureSeeded(): Promise<void> {
  if (!seeded) {
    const sql = getDb();
    seeded = seedIfEmpty(sql).catch((error) => {
      seeded = null;
      throw error;
    });
  }
  return seeded;
}
