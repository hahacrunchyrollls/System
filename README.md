# BIMEMS — BuildCore Integrated Materials and Equipment Management System

Academic prototype for **INTE 1056 Final Project** (BuildCore Construction Materials and
Equipment Supply Corporation). Built with **Next.js (App Router) + TypeScript + Tailwind CSS +
SQLite**, it demonstrates a connected enterprise information system across sales, warehouse,
procurement, quality, rental, maintenance, HR and customer service.

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The SQLite database (`data/buildcore.db`) is created and seeded
with sample records automatically on first run.

```bash
npm run build   # production build
npm start       # serve the production build
```

> The sample database file is excluded from git (`/data/`). Delete `data/buildcore.db` to reset
> all records back to the seeded demonstration dataset.

Requires **Node.js 20 or later** (the project was developed on Node 24).

## Deploy on Debian 13 (VPS)

### One-shot installer (`install.sh`)

`install.sh` installs Node.js, nginx, the systemd service and a Let's Encrypt
certificate, then builds and starts the app.

**Updating is just a re-run.** Once the app is installed, running the script
again downloads `hahacrunchyrollls/System@main` from GitHub and replaces the
code in `/opt/bimems`, then rebuilds and restarts the service. The database at
`/var/lib/bimems/buildcore.db` and the `SESSION_SECRET` are kept, and the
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
scp .\install.sh .\package.json .\package-lock.json root@YOUR_VPS_IP:/opt/bimems/
scp -r .\src .\public .\next.config.ts .\tsconfig.json .\postcss.config.mjs `
       .\next-env.d.ts root@YOUR_VPS_IP:/opt/bimems/
ssh root@YOUR_VPS_IP
bash /opt/bimems/install.sh --domain app.example.com --email you@example.com
```

Do not upload `node_modules/`, `.next/` or `data/` — `better-sqlite3` must be
compiled on the server, and a fresh database is seeded on first launch.

It prompts for the domain if `--domain` is omitted. The app is served from
`/opt/bimems`, its database lives at `/var/lib/bimems/buildcore.db`, and the
environment file at `/etc/bimems.env`.

Common options:

```bash
sudo bash install.sh --domain app.example.com --email you@example.com -y
sudo bash install.sh --source /path/to/local/System-Project
sudo bash install.sh --repo owner/name --branch main --token ghp_xxx
sudo bash install.sh --no-tls            # nginx over HTTP only
sudo bash install.sh --no-nginx          # app on 127.0.0.1 only
```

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

Registration is also fully functional (`/register`). Administrator accounts are created by an
existing administrator in **User Accounts**; self-registration offers all non-administrator roles
for demonstration purposes only.

## Implementation coverage (per project directive)

| Feature | Module | Coverage |
| --- | --- | --- |
| F-001 User Account and Access Management | Login / Register / User Accounts | **Fully functional** — registration, login, logout, role-based navigation and server-side authorization |
| F-002 Customer and Material Order Management | Orders | Interactive, persisted to SQLite |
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
      orders/              order entry + status tracking
      inventory/           full CRUD (selected functional feature)
      procurement/         suppliers, purchase requests, purchase orders
      receiving/           goods receiving + linked quality inspection
      rental/              equipment availability + reservations
      maintenance/         schedules, completion, inspection clearance
      employees/           qualifications + availability
      service/             complaints + replacement requests
      users/               administrator account management
    actions/               server actions (validation + authorization + SQLite)
    login/ register/       authentication screens
  components/              UI kit, icons, sidebar, auth shell
  lib/
    db.ts                  schema, seed data, singleton connection
    auth.ts                scrypt passwords, signed session cookies, guards
    roles.ts               role model and module access matrix
    validation.ts          form field parsing helpers
```

## Notes and limitations

- Sample records only — they do not represent actual BuildCore data.
- The prototype is not connected to SAP; SAP module areas (SD, MM, HCM, WM, EAM, CS, QM) are used
  as an academic reference.
- Payment, transport, barcode/RFID, IoT, payroll, biometrics, SMS/e-mail and live deployment
  integrations are excluded as stated in the project delimitations.
- SQLite on the local file system is intended for classroom demonstration. Deploying to a
  serverless platform would require a managed database instead.
