# CoreSync — Furniture Manufacturing and Retail Operations System

Academic prototype for **INTE 1056 Final Project** (CoreSync Furniture Corporation). Built with
**Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (Postgres)**, it demonstrates a
connected enterprise information system across furniture sales, warehouse, procurement, quality,
equipment rental, maintenance, HR and customer service.

## Database (Supabase)

The app talks to Supabase over the Postgres connection string. Nothing runs locally
and no database file is kept in the repository.

1. Create a Supabase project (or reuse one).
2. Apply the schema once: open the **SQL editor** and paste `supabase/schema.sql`, or
   run `psql "$SUPABASE_DB_URL" -f supabase/schema.sql`.
3. Copy the connection string from **Project Settings → Database** — either the
   **transaction pooler** (port `6543`, recommended for serverless) or the direct
   connection.
4. Set it in the environment:

```bash
# .env.local
SUPABASE_DB_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
SESSION_SECRET=change-me
```

The demonstration dataset is inserted automatically the first time the app opens
with an empty `users` table, so a fresh Supabase project starts with the sample
records and the demo accounts below.

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

```bash
npm run build   # production build
npm start       # serve the production build
```

Requires **Node.js 20 or later** (the project was developed on Node 24).

## Core capabilities

- **Omnichannel orders** — each order records its channel (showroom, telephone,
  social, corporate) and its lines are finished-goods variants (design, colour,
  size, finish) validated against the product catalog.
- **Real-time ATP** — a line may not exceed the complete kits available from
  uncommitted component stock. Confirming an order reserves the components of
  its bill of materials; cancelling releases them; delivering issues the stock.
- **Customer profiles** — create, edit and archive customers with type, e-mail
  and address; orders and service tickets reference them.
- **Component warehousing and QC** — received goods add stock only when an
  inspection is accepted, so uninspected items stay out of ATP.
- **Dispatch readiness** — reservations check equipment status and installer
  qualification before a delivery/installation slot is committed.
- **Finance view** — revenue, open pipeline, inventory valuation and order value
  by channel, computed from the transactional tables.

## Deploy on Debian 13 (VPS)

### One-shot installer (`install.sh`)

`install.sh` installs Node.js, nginx, the systemd service and a Let's Encrypt
certificate, then builds and starts the app.

**Updating is just a re-run.** Once the app is installed, running the script
again downloads `hahacrunchyrollls/System@main` from GitHub and replaces the
code in `/opt/coresync`, then rebuilds and restarts the service. The Supabase
database and the `SESSION_SECRET` are kept, and the
settings from the first run (domain, port, branch) are remembered, so no
options are needed. If the new code fails to build, the previous version is
restored and started again.

```bash
sudo bash install.sh          # update to the latest main
```

The first run installs from whichever of these applies:

1. `--source PATH` — a folder you upload yourself;
2. otherwise, the folder the script sits in, if it contains `package.json`;
3. otherwise, a tarball from GitHub (`--from-repo` forces this).

A re-run skips (2) and always pulls from GitHub unless `--source` is given.

From Windows (PowerShell):

```powershell
scp .\install.sh .\package.json .\package-lock.json root@YOUR_VPS_IP:/opt/coresync/
scp -r .\src .\public .\next.config.ts .\tsconfig.json .\postcss.config.mjs `
       .\next-env.d.ts root@YOUR_VPS_IP:/opt/coresync/
ssh root@YOUR_VPS_IP
bash /opt/coresync/install.sh --domain app.example.com --email you@example.com
```

Do not upload `node_modules/`, `.next/` or `.env*` — dependencies are installed on
the server and the database lives in Supabase.

A fresh install asks for the domain and the Supabase connection string (pass
`--supabase-db-url` to skip the prompt). The app is served from `/opt/coresync`,
and the environment file is `/etc/coresync.env`.

Common options:

```bash
sudo bash install.sh --domain app.example.com --email you@example.com -y
sudo bash install.sh --source /path/to/local/System-Project
sudo bash install.sh --repo owner/name --branch main --token ghp_xxx
sudo bash install.sh --no-tls            # nginx over HTTP only
sudo bash install.sh --no-nginx          # app on 127.0.0.1 only
```

## Deploy on Vercel or Render

Both host the same Next.js app; the database stays in Supabase, so nothing is
stored on the host.

Environment variables in either dashboard:

| Variable | Value |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase connection string — use the **transaction pooler (port 6543)** on serverless hosts |
| `SESSION_SECRET` | long random string (`openssl rand -hex 32`) |
| `ADMIN_USERNAME` | administrator username (no public sign-up) |
| `ADMIN_PASSWORD` | administrator password |
| `ADMIN_NAME` | optional display name |
| `SUPABASE_POOL_MAX` | optional; set `1` on Vercel so each function holds one connection |

Apply `supabase/schema.sql` once (and any file under `supabase/migrations/`)
before the first request. The demo data seeds itself on the first page load,
guarded by a Postgres advisory lock so concurrent cold starts cannot double-seed.

**Vercel** — import the repository, framework auto-detects Next.js, add the
variables above, deploy. Build does not need the database: the module pages
render dynamically.

**Render** — create a Web Service (Node), build `npm install && npm run build`,
start `npm start`, health check `/login`, then add the same variables.

The Postgres client runs with `prepare: false`, so the pooler works unchanged.

### Alternative deployer (`scripts/deploy-debian13.sh`)

A thin wrapper that forwards every argument to the root `install.sh`:

```bash
sudo bash scripts/deploy-debian13.sh --domain app.example.com
```

Before running, point the domain's DNS A record at the server (DNS-only, not proxied)
and make sure ports 80 and 443 are reachable.


## Automated checks (TC-001 – TC-012)

With the dev server running:

```bash
npm run test:e2e
```

The script drives Chrome or Edge (through `playwright-core`, no browser download needed),
executes the twelve documented test cases, saves screenshots to `artifacts/`, and prints a
pass/fail summary. Results are recorded in `TESTING.md` after the checks are run.

## Demo accounts

| Role | Username | Password |
| --- | --- | --- |
| System Administrator | `admin` | `Admin@123` |
| Sales User | `sales` | `Sales@123` |
| Warehouse User | `warehouse` | `Warehouse@123` |
| Procurement User | `procurement` | `Procurement@123` |
| Quality Inspector | `quality` | `Quality@123` |
| Rental Coordinator | `rental` | `Rental@123` |
| Maintenance User | `maintenance` | `Maintenance@123` |
| HR User | `hr` | `Hr@123` |
| Customer Service User | `service` | `Service@123` |
| Management User | `manager` | `Manager@123` |

Public sign-up is disabled: only an administrator can create accounts, from
**User Accounts**, where the role is chosen. The administrator itself is
bootstrapped from `ADMIN_USERNAME` / `ADMIN_PASSWORD` (and optional
`ADMIN_NAME`) in the environment, so a fresh deployment has exactly one way in.

## Implementation coverage (per project directive)

| Feature | Module | Coverage |
| --- | --- | --- |
| F-001 User Account and Access Management | Login / User Accounts | **Fully functional** — env-bootstrapped administrator, admin-created accounts with roles, login, logout and server-side authorization |
| F-002 Customer and Material Order Management | Orders | Interactive, persisted to Supabase |
| F-003 Inventory and Warehouse Management | Inventory | **Fully functional CRUD** — create, read, update, delete/deactivate with validation |
| F-004 Procurement and Supplier Management | Procurement | Interactive, persisted |
| F-005 Goods Receiving and Quality Inspection | Receiving & QC | Interactive, persisted; inspection linked to receiving |
| F-006 Equipment Rental and Reservation Management | Rental | Interactive, persisted; availability blocking |
| F-007 Equipment Maintenance and Condition Management | Maintenance | Interactive, persisted; maintenance → inspection clearance flow |
| F-008 Employee and Operator Assignment Management | Employees | Interactive, persisted |
| F-009 Customer Service and Replacement Request Management | Customer Service | Interactive, persisted |
| F-010 Dashboard and Operational Reports | Dashboard | Live summary counts from system data |

All module screens use the same visual system, shared dashboard and role-aware navigation (SO-011).

## Business rules implemented

| Rule | Where |
| --- | --- |
| 13. Unique item code | `materials.item_code UNIQUE COLLATE NOCASE` + validation message |
| 14. Required description, unit, location, quantity | Inventory server action validation + DB NOT NULL |
| 15. Quantity must not be negative | `CHECK (quantity >= 0)` + validation |
| 16. Authentication required | `requireUser()` in the protected route-group layout and actions |
| 17. Authorized roles only | `lib/roles.ts` access matrix checked by pages and every server action |
| 18. Maintenance/inspection units cannot be rented | Reservation action and dropdown block units under maintenance or awaiting inspection |
| 19. Reservation needs customer, equipment, period | Required fields + date-order validation + overlap check |
| 20. Operator must be qualified and available | Reservation action verifies qualification and availability |
| 21. Inspection links to a receiving record | Required receiving reference (FK `inspections.receiving_id`) |
| 22. Replacement request needs reason + order reference | Required fields + existing-order validation |

## Project structure

```
src/
  app/
    (app)/                 protected route group (sidebar + role checks)
      dashboard/           live operational summaries
      orders/              omnichannel order entry, ATP promise + status tracking
      customers/           customer profile CRUD (showroom, corporate, project)
      inventory/           components and finished-goods variants
      procurement/         suppliers, purchase requests, purchase orders
      receiving/           goods receiving + linked quality inspection
      rental/              dispatch: fleet/crew readiness + reservations
      maintenance/         schedules, completion, inspection clearance
      employees/           qualifications + availability
      service/             complaints + replacement requests
      finance/             revenue, pipeline, valuation, channel mix
      users/               administrator account management
    actions/               server actions (validation + authorization + Supabase)
    login/                 sign-in screen
  components/              UI kit, icons, sidebar, auth shell
  lib/
    db.ts                  connection, demo seed (components, variants, BOM)
    atp.ts                 available-to-promise + reservation moves
    auth.ts                scrypt passwords, signed session cookies, guards
    roles.ts               role model and module access matrix
    validation.ts          form field parsing helpers
```

## Notes and limitations

- Sample records only — they do not represent actual CoreSync data.
- The prototype is not connected to SAP; SAP module areas (SD, MM, HCM, WM, EAM, CS, QM) are used
  as an academic reference.
- Payment, transport, barcode/RFID, IoT, payroll, biometrics, SMS/e-mail and live deployment
  integrations are excluded as stated in the project delimitations.
- The database is Supabase (managed Postgres), so the app runs on any host with
  outbound HTTPS to Supabase; no local database file or native build step is needed.
