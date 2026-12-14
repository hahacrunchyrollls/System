import postgres from "postgres";
import { hashPassword, verifyPassword } from "./password";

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

  // A serverless platform starts many short-lived instances. Each one holding
  // a pool of connections exhausts Supabase's session pooler, which shows up as
  // random 500s ("too many clients") on whichever request loses the race. One
  // connection per instance, released quickly, keeps it stable.
  const serverless = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME,
  );

  const sql = postgres(connectionString(), {
    max: Number(process.env.SUPABASE_POOL_MAX ?? (serverless ? 1 : 5)),
    idle_timeout: serverless ? 10 : 20,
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

/**
 * The administrator account comes from the environment, not from the seed:
 * there is no public registration, so ADMIN_USERNAME / ADMIN_PASSWORD are the
 * only way in on a fresh deployment.
 */
function adminCredentials(): {
  username: string;
  password: string;
  name: string;
} | null {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!username || !password) return null;
  const name = process.env.ADMIN_NAME?.trim() || "System Administrator";
  return { username, password, name };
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
  await sql.begin(async (tx) => {
    // Serialise concurrent cold starts. On a serverless platform two instances
    // can receive the first request at once; without this lock both would see
    // an empty users table and race to seed.
    await tx`select pg_advisory_xact_lock(hashtext('coresync-demo-seed'))`;
    const [{ count }] = await tx<[{ count: number }]>`
      select count(*)::int as count from users
    `;
    if (count > 0) return;

    // ---------------------------------------------------------------- users
    const admin = adminCredentials();
    if (!admin) {
      throw new Error(
        "ADMIN_USERNAME and ADMIN_PASSWORD must be set: there is no public " +
          "registration, so the administrator account is created from them.",
      );
    }
    await tx`
      insert into users (full_name, username, password_hash, role)
      values (${admin.name}, ${admin.username}, ${hashPassword(admin.password)}, 'administrator')
    `;

    const users: Array<[string, string, string, string]> = [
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

    // Sequences are not rolled back, so never assume 1..n: resolve the ids the
    // insert actually produced and reference those.
    const locationRows = await tx<Array<{ location_id: number }>>`
      select location_id from locations order by location_id
    `;
    const locId = (position: number): number =>
      locationRows[position - 1]?.location_id ?? locationRows[0].location_id;

    // ------------------------------------------------ components (warehouse)
    // UrbanNest is a retailer/distributor with no manufacturing: these are the
    // knock-down components and consumables that arrive from suppliers and are
    // verified against each product's bill of materials.
    const components: Array<[string, string, string, string, number, number, number, number]> = [
      ["CMP-001", "Sofa Frame Kit", "Frame", "set", 320, 100, 1, 4200],
      ["CMP-002", "Dining Table Top", "Panel", "piece", 240, 80, 3, 5200],
      ["CMP-003", "Cabinet Carcass Panel", "Panel", "sheet", 150, 50, 1, 1800],
      ["CMP-004", "Seat Foam Cushion", "Upholstery", "piece", 90, 30, 2, 850],
      ["CMP-005", "Linen Fabric Roll", "Upholstery", "meter", 480, 150, 2, 320],
      ["CMP-006", "Boucle Fabric Roll", "Upholstery", "meter", 260, 100, 2, 410],
      ["CMP-007", "Steel Leg Set", "Hardware", "set", 120, 40, 1, 1100],
      ["CMP-008", "Soft-close Hinge Pack", "Hardware", "pack", 640, 200, 3, 260],
      ["CMP-009", "Drawer Slide Pair", "Hardware", "pair", 280, 90, 3, 480],
      ["CMP-010", "Assembly Hardware Pack", "Hardware", "pack", 64, 24, 1, 320],
      ["CMP-011", "Assembly Instruction Sheet", "Document", "piece", 410, 150, 1, 40],
      ["CMP-012", "Table Webbing Roll", "Upholstery", "roll", 36, 12, 2, 700],
    ];
    for (const [code, desc, category, unit, qty, reorder, location, price] of components) {
      await tx`
        insert into materials
          (item_code, description, category, unit, quantity, reorder_level, location_id, status, kind, unit_price)
        values (${code}, ${desc}, ${category}, ${unit}, ${qty}, ${reorder}, ${locId(location)}, 'active', 'component', ${price})
      `;
    }

    // ------------------------------------------------- finished goods (ATP)
    // Every row is a sellable variant; the attributes are what the sales order
    // validates against, so an invalid combination simply does not exist.
    type ProductSeed = {
      code: string;
      description: string;
      category: string;
      design: string;
      color: string;
      size: string;
      finish: string;
      qty: number;
      reorder: number;
      location: number;
      price: number;
    };
    const products: ProductSeed[] = [
      { code: "PRD-001", description: "Aria 3-Seater Sofa", category: "Sofa", design: "Aria", color: "Teal", size: "3-seat", finish: "Linen", qty: 14, reorder: 4, location: 2, price: 48900 },
      { code: "PRD-002", description: "Aria 3-Seater Sofa", category: "Sofa", design: "Aria", color: "Mustard", size: "3-seat", finish: "Linen", qty: 9, reorder: 4, location: 2, price: 48900 },
      { code: "PRD-003", description: "Aria Loveseat", category: "Sofa", design: "Aria", color: "Teal", size: "2-seat", finish: "Linen", qty: 11, reorder: 3, location: 2, price: 32900 },
      { code: "PRD-004", description: "Haven Dining Table", category: "Dining", design: "Haven", color: "Walnut", size: "6-seat", finish: "Lacquer", qty: 8, reorder: 3, location: 3, price: 36900 },
      { code: "PRD-005", description: "Haven Dining Table", category: "Dining", design: "Haven", color: "Natural", size: "4-seat", finish: "Lacquer", qty: 6, reorder: 2, location: 3, price: 28900 },
      { code: "PRD-006", description: "Cove Bed Frame", category: "Bedroom", design: "Cove", color: "Oak", size: "Queen", finish: "Matte", qty: 7, reorder: 2, location: 1, price: 27900 },
      { code: "PRD-007", description: "Cove Bed Frame", category: "Bedroom", design: "Cove", color: "Walnut", size: "King", finish: "Matte", qty: 5, reorder: 2, location: 1, price: 32900 },
      { code: "PRD-008", description: "Loft Bookcase", category: "Storage", design: "Loft", color: "Oak", size: "5-tier", finish: "Matte", qty: 12, reorder: 4, location: 1, price: 15900 },
      { code: "PRD-009", description: "Loft Bookcase", category: "Storage", design: "Loft", color: "Walnut", size: "3-tier", finish: "Matte", qty: 10, reorder: 3, location: 1, price: 11900 },
      { code: "PRD-010", description: "Nook Armchair", category: "Seating", design: "Nook", color: "Sand", size: "1-seat", finish: "Boucle", qty: 16, reorder: 5, location: 2, price: 18900 },
      { code: "PRD-011", description: "Nook Armchair", category: "Seating", design: "Nook", color: "Rust", size: "1-seat", finish: "Boucle", qty: 13, reorder: 5, location: 2, price: 18900 },
      { code: "PRD-012", description: "Metro Office Desk", category: "Office", design: "Metro", color: "Graphite", size: "140 cm", finish: "Laminate", qty: 9, reorder: 3, location: 3, price: 22900 },
    ];
    for (const p of products) {
      await tx`
        insert into materials
          (item_code, description, category, unit, quantity, reorder_level, location_id, status,
           kind, design, color, size, finish, unit_price)
        values (${p.code}, ${p.description}, ${p.category}, 'unit', ${p.qty}, ${p.reorder},
                ${locId(p.location)}, 'active', 'product', ${p.design}, ${p.color}, ${p.size}, ${p.finish}, ${p.price})
      `;
    }

    const materialId = async (code: string): Promise<number> => {
      const [row] = await tx<[{ material_id: number }]>`
        select material_id from materials where item_code = ${code}
      `;
      return row.material_id;
    };

    // ------------------------------------------------ multi-level BOM (F-002)
    const boms: Array<[string, Array<[string, number]>]> = [
      ["PRD-001", [["CMP-001", 1], ["CMP-004", 3], ["CMP-005", 9], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-002", [["CMP-001", 1], ["CMP-004", 3], ["CMP-005", 9], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-003", [["CMP-001", 1], ["CMP-004", 2], ["CMP-005", 6], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-004", [["CMP-002", 1], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-005", [["CMP-002", 1], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-006", [["CMP-001", 1], ["CMP-003", 2], ["CMP-008", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-007", [["CMP-001", 1], ["CMP-003", 2], ["CMP-008", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-008", [["CMP-003", 2], ["CMP-009", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-009", [["CMP-003", 1], ["CMP-009", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-010", [["CMP-001", 1], ["CMP-004", 1], ["CMP-006", 3], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-011", [["CMP-001", 1], ["CMP-004", 1], ["CMP-006", 3], ["CMP-007", 1], ["CMP-010", 1], ["CMP-011", 1]]],
      ["PRD-012", [["CMP-002", 1], ["CMP-007", 1], ["CMP-009", 1], ["CMP-010", 1], ["CMP-011", 1]]],
    ];
    for (const [productCode, items] of boms) {
      const productId = await materialId(productCode);
      for (const [componentCode, qty] of items) {
        await tx`
          insert into bom_items (product_id, component_id, quantity)
          values (${productId}, ${await materialId(componentCode)}, ${qty})
        `;
      }
    }

    // ------------------------------------------------------------ customers
    const customers: Array<[string, string, string]> = [
      ["Casa Manila Interiors", "(034) 433-1120", "interior studio"],
      ["Metro Living Furniture", "(034) 434-2211", "retailer"],
      ["Sunrise Hotel Group", "(034) 435-8890", "hospitality"],
      ["Prime Office Solutions", "(034) 436-1145", "corporate"],
      ["Negros Hotel Supplies", "(034) 437-2200", "wholesaler"],
    ];
    const profiles: Array<[string, string, string]> = [
      ["casa@example.ph", "Unit 4, Lacson St., Bacolod", "commercial"],
      ["metro@example.ph", "12 Araneta Ave., Bacolod", "retailer"],
      ["projects@example.ph", "Rizal St., Bacolod", "hotel"],
      ["fitout@example.ph", "Business Park, Iloilo", "corporate"],
      ["supply@example.ph", "North Drive, Bacolod", "wholesaler"],
    ];
    for (let i = 0; i < customers.length; i += 1) {
      const [name, contact, type] = customers[i];
      const [email, address, customerType] = profiles[i] ?? ["", "", type];
      await tx`
        insert into customers (customer_name, contact_details, customer_type, email, address, status)
        values (${name}, ${contact}, ${customerType}, ${email}, ${address}, 'active')
      `;
    }

    const customerRows = await tx<Array<{ customer_id: number }>>`
      select customer_id from customers order by customer_id
    `;
    const custId = (position: number): number =>
      customerRows[position - 1]?.customer_id ?? customerRows[0].customer_id;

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
    const supplierRows = await tx<Array<{ supplier_id: number }>>`
      select supplier_id from suppliers order by supplier_id
    `;
    const supId = (position: number): number =>
      supplierRows[position - 1]?.supplier_id ?? supplierRows[0].supplier_id;

    // --------------------------------------------------------------- orders
    type OrderSeed = {
      code: string;
      customer: number;
      ordered: number;
      delivery: number;
      status: string;
      channel: string;
      remarks: string;
      items: Array<[string, number]>;
    };
    const orders: OrderSeed[] = [
      {
        code: "ORD-1001",
        customer: 1,
        ordered: -12,
        delivery: -5,
        status: "confirmed",
        channel: "showroom",
        remarks: "Lobby seating for the hotel project",
        items: [
          ["PRD-001", 6],
          ["PRD-010", 4],
        ],
      },
      {
        code: "ORD-1002",
        customer: 2,
        ordered: -7,
        delivery: -2,
        status: "processing",
        channel: "phone",
        remarks: "Retail replenishment for the branch showroom",
        items: [["PRD-003", 5]],
      },
      {
        code: "ORD-1003",
        customer: 3,
        ordered: -3,
        delivery: 1,
        status: "ready",
        channel: "corporate",
        remarks: "Guest-room set for the new wing",
        items: [
          ["PRD-004", 8],
          ["PRD-006", 8],
        ],
      },
      {
        code: "ORD-1004",
        customer: 4,
        ordered: -20,
        delivery: -10,
        status: "delivered",
        channel: "corporate",
        remarks: "Office fit-out, delivered and installed",
        items: [["PRD-012", 9]],
      },
      {
        code: "ORD-1005",
        customer: 5,
        ordered: -9,
        delivery: -3,
        status: "delivered",
        channel: "social",
        remarks: "Guest-room storage units",
        items: [
          ["PRD-008", 6],
          ["PRD-009", 4],
        ],
      },
      {
        code: "ORD-1006",
        customer: 2,
        ordered: -1,
        delivery: 3,
        status: "pending",
        channel: "social",
        remarks: "Awaiting customer fabric confirmation",
        items: [["PRD-011", 3]],
      },
    ];
    const salesId = await userId("sales");
    const orderIds: number[] = [];
    for (const o of orders) {
      const [orderRow] = await tx<[{ order_id: number }]>`
        insert into orders
          (order_code, customer_id, order_date, requested_delivery_date, status, channel, remarks, created_by)
        values (${o.code}, ${custId(o.customer)}, ${isoDate(o.ordered)}, ${isoDate(o.delivery)},
                ${o.status}, ${o.channel}, ${o.remarks}, ${salesId})
        returning order_id
      `;
      orderIds.push(orderRow.order_id);
      for (const [code, qty] of o.items) {
        const [mat] = await tx<[{ material_id: number; unit: string; unit_price: number }]>`
          select material_id, unit, unit_price from materials where item_code = ${code}
        `;
        await tx`
          insert into order_items (order_id, material_id, quantity, unit, unit_price)
          values (${orderRow.order_id}, ${mat.material_id}, ${qty}, ${mat.unit}, ${mat.unit_price})
        `;
      }
    }

    // Orders seeded as confirmed or later already hold their components, so
    // apply the same reservation the status change would have made.
    for (const o of orders) {
      if (!["confirmed", "processing", "ready"].includes(o.status)) continue;
      const [orderRow] = await tx<[{ order_id: number }]>`
        select order_id from orders where order_code = ${o.code}
      `;
      for (const [code, qty] of o.items) {
        const productId = await materialId(code);
        const parts = await tx<Array<{ component_id: number; quantity: number }>>`
          select component_id, quantity from bom_items where product_id = ${productId}
        `;
        for (const part of parts) {
          await tx`
            update materials
            set reserved_quantity = reserved_quantity + ${part.quantity * qty}
            where material_id = ${part.component_id}
          `;
        }
      }
    }

    // -------------------------------------------------------------- purchase
    const warehouseId = await userId("warehouse");
    const [req1] = await tx<[{ request_id: number }]>`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("CMP-001")}, 20, 'Sofa frame kits below reorder level',
              'approved', ${warehouseId})
      returning request_id
    `;
    const [req2] = await tx<[{ request_id: number }]>`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("CMP-005")}, 15, 'Linen fabric shortage for the upholstery line',
              'pending', ${warehouseId})
      returning request_id
    `;
    await tx`
      insert into purchase_requests
        (material_id, requested_quantity, reason, status, requested_by)
      values (${await materialId("CMP-004")}, 30, 'Seat foam replenishment for pending orders',
              'approved', ${warehouseId})
    `;

    const [po1] = await tx<[{ po_id: number }]>`
      insert into purchase_orders
        (po_code, supplier_id, request_id, order_date, status, remarks)
      values ('PO-2001', ${supId(3)}, ${req1.request_id}, ${isoDate(-4)}, 'approved',
              'Narra board replenishment order')
      returning po_id
    `;
    await tx`
      insert into purchase_orders
        (po_code, supplier_id, request_id, order_date, status, remarks)
      values ('PO-2002', ${supId(2)}, ${req2.request_id}, ${isoDate(-1)}, 'draft',
              'Awaiting fabric supplier confirmation')
    `;

    // ------------------------------------------------------------- receiving
    const [rec1] = await tx<[{ receiving_id: number }]>`
      insert into receivings
        (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
      values ('RCV-3001', ${po1.po_id}, ${supId(3)}, ${await materialId("CMP-005")}, 20, 'meter', ${locId(1)},
              ${isoDate(-2)}, 'received')
      returning receiving_id
    `;
    const [rec2] = await tx<[{ receiving_id: number }]>`
      insert into receivings
        (receiving_code, po_id, supplier_id, material_id, received_quantity, unit, location_id, received_date, status)
      values ('RCV-3002', null, ${supId(2)}, ${await materialId("CMP-002")}, 150, 'piece', ${locId(3)},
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
      ["EQ-001", "Delivery Truck 01 (Isuzu)", "good", "reserved", "Booked for the hotel installation"],
      ["EQ-002", "Delivery Truck 02 (Isuzu)", "needs_repair", "under_maintenance", "Brake service overdue"],
      ["EQ-003", "Delivery Van 03 (Hiace)", "good", "reserved", "Assigned to the Bacolod route"],
      ["EQ-004", "Delivery Van 04 (Hiace)", "good", "available", "Road-ready"],
      ["EQ-005", "Forklift FL-01", "good", "available", "Cleared for warehouse use"],
      ["EQ-006", "Power Tool Kit PT-06", "inspection_pending", "awaiting_inspection", "Post-job inspection pending"],
      ["EQ-007", "Assembly Tool Set AS-07", "good", "available", "Returned and cleared"],
      ["EQ-008", "Delivery Truck 05 (Isuzu)", "needs_repair", "under_maintenance", "Aircon compressor replacement"],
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
      ["EMP-001", "Ramon Dela Cruz", "Installation Supervisor", "available"],
      ["EMP-002", "Joselito Santos", "Senior Installer", "on_leave"],
      ["EMP-003", "Maria Lopez", "Furniture Installer", "available"],
      ["EMP-004", "Carlo Reyes", "Furniture Installer", "available"],
      ["EMP-005", "Elena Villanueva", "Assembly Specialist", "available"],
      ["EMP-006", "Edgar Ramos", "Furniture Installer", "available"],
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
      ["RES-4001", custId(1), await equipmentId("EQ-003"), await employeeId("EMP-003"), 5, 7, "confirmed"],
      ["RES-4002", custId(2), await equipmentId("EQ-001"), await employeeId("EMP-001"), 2, 4, "confirmed"],
      ["RES-4003", custId(4), await equipmentId("EQ-005"), null, 9, 11, "rescheduled"],
      ["RES-4004", custId(5), await equipmentId("EQ-007"), await employeeId("EMP-005"), -10, -5, "returned"],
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
      values (${custId(1)}, ${orderIds[0]}, 'Delivery delay', 'Furniture arrived after the agreed delivery date.', 'open')
      returning complaint_id
    `;
    const [complaint2] = await tx<[{ complaint_id: number }]>`
      insert into complaints (customer_id, order_id, complaint_type, details, status)
      values (${custId(2)}, ${orderIds[1]}, 'Product quality',
              'Linen upholstery shows uneven dye lots; customer requests replacement.', 'investigating')
      returning complaint_id
    `;
    const [complaint3] = await tx<[{ complaint_id: number }]>`
      insert into complaints (customer_id, order_id, complaint_type, details, status)
      values (${custId(4)}, ${orderIds[3]}, 'Delivery concern',
              'Short delivery on dining chairs; receiving record needs verification.', 'resolved')
      returning complaint_id
    `;

    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint2.complaint_id}, ${orderIds[1]}, 'Damaged packaging on several fabric rolls', 'pending_verification')
    `;
    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint1.complaint_id}, ${orderIds[0]}, 'Delivery delay delayed the hotel opening', 'pending_verification')
    `;
    await tx`
      insert into replacement_requests (complaint_id, order_id, reason, status)
      values (${complaint3.complaint_id}, ${orderIds[3]}, 'Missing four dining chairs from the delivery', 'verified')
    `;
  });
}

/**
 * Keep the environment administrator in place even when the database already
 * has data: create it if missing, restore its role/status, and reset the
 * password when the env value no longer matches. This makes the env the source
 * of truth without touching the other accounts.
 */
export async function ensureAdminAccount(sql: Sql): Promise<void> {
  const admin = adminCredentials();
  if (!admin) {
    // No env credentials. That is only fatal when there is no administrator at
    // all; an existing deployment keeps working until the variables are added.
    const [{ count }] = await sql<[{ count: number }]>`
      select count(*)::int as count from users
      where role = 'administrator' and status = 'active'
    `;
    if (count > 0) return;
    throw new Error(
      "ADMIN_USERNAME and ADMIN_PASSWORD must be set: there is no public " +
        "registration and no administrator account exists yet.",
    );
  }

  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('coresync-admin-sync'))`;
    const [existing] = await tx<
      [{ user_id: number; password_hash: string; role: string; status: string }?]
    >`
      select user_id, password_hash, role, status
      from users where lower(username) = lower(${admin.username})
    `;

    if (!existing) {
      await tx`
        insert into users (full_name, username, password_hash, role)
        values (${admin.name}, ${admin.username}, ${hashPassword(admin.password)}, 'administrator')
      `;
      return;
    }

    const passwordMatches = verifyPassword(admin.password, existing.password_hash);
    if (!passwordMatches || existing.role !== "administrator" || existing.status !== "active") {
      await tx`
        update users
        set password_hash = ${passwordMatches ? existing.password_hash : hashPassword(admin.password)},
            role = 'administrator',
            status = 'active',
            full_name = ${admin.name}
        where user_id = ${existing.user_id}
      `;
    }
  });
}

/**
 * Called by layouts and actions that need the demo rows and the admin account.
 * Safe to call repeatedly; the seed only inserts into an empty database.
 */
let seeded: Promise<void> | null = null;
export function ensureSeeded(): Promise<void> {
  if (!seeded) {
    const sql = getDb();
    seeded = (async () => {
      await seedIfEmpty(sql);
      await ensureAdminAccount(sql);
    })().catch((error) => {
      seeded = null;
      throw error;
    });
  }
  return seeded;
}
