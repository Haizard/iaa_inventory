# Midrock Hardware — Inventory & Supply Platform

Public storefront plus a staff inventory console for **Midrock Hardware Ltd**, Arusha.

- **Storefront** (`/`) — marketing pages and a live product catalogue fed from the inventory database.
- **Staff console** (`/admin`) — products, suppliers, purchases, POS, customers, reports and settings.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + Vite + TypeScript |
| UI | Tailwind CSS 4 + shadcn/ui patterns + Phosphor icons |
| 3D | three.js (hero scene, lazy-loaded) |
| State | Zustand + TanStack Query |
| Forms | React Hook Form + Zod |
| Charts | Recharts |
| Backend | Node.js + Express + TypeScript |
| ORM | Prisma |
| Database | PostgreSQL |
| Auth | JWT |

## Setup

### 1. Database

PostgreSQL must be running and the `inventory_db` database must exist. Configure the
connection in `server/.env`:

```bash
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/inventory_db"
JWT_SECRET="<random secret>"
PORT=5001
```

### 2. Server

```bash
cd server
npm install
npx prisma migrate dev
npx tsx src/seed.ts          # base demo data (users, suppliers, sample stock)
npx tsx src/seed-hardware.ts # hardware catalogue (products, categories, brands)
npm run dev                  # http://localhost:5001
```

### 3. Client

```bash
cd client
npm install
npm run dev                  # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:5001` locally. Override the target with
`VITE_API_PROXY_TARGET` if your server runs elsewhere. This proxy is dev-only.

## Vercel deployment

The root `vercel.json` deploys the app as a single Vercel project:

- `/api/*` routes to the Express app through `api/index.js`.
- Every other path serves the built Vite SPA (`client/dist`), including client-side
  routes such as `/scan` and `/admin/products`.
- The browser calls same-origin `/api`, so no CORS or service bindings are needed.

Set these environment variables on the Vercel project (not in `vercel.json`):
`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` and `CRON_SECRET`. `VERCEL=1` is provided by
Vercel and prevents the Express app from opening a local port listener.

`GET /api/health` now reports whether those variables are present, whether
`DATABASE_URL` has a valid PostgreSQL protocol, and whether the database is
reachable. It returns booleans only — no secret values.

The server also normalizes common copy/paste mistakes in `DATABASE_URL` and
`DIRECT_URL`: surrounding quotes from `.env`, `@//host` and `/:5432/`. Paste the
clean value without quotes when possible.

The root `package.json` also declares the backend runtime dependencies and a
`postinstall` hook that generates the Prisma client, so the serverless function can
resolve them at runtime.

## Routes

### Public site
| Path | Page |
|------|------|
| `/` | Home (three.js hero, categories, featured products) |
| `/products` | Catalogue with search, category filters and sorting |
| `/products/:id` | Product detail with live stock status |
| `/scan` | Barcode lookup (camera or typed code), no login |
| `/scan/:code` | Public product result for a scanned barcode |
| `/about` | Company background |
| `/contact` | Quote request (opens a pre-filled email) |

### Staff console
| Path | Page |
|------|------|
| `/admin/login` | Staff sign-in |
| `/admin` | Dashboard |
| `/admin/products` | Product management |
| `/admin/categories` | Categories |
| `/admin/suppliers` | Suppliers |
| `/admin/sales` | Point of sale |
| `/admin/sales/history` | Order history |
| `/admin/invoices` | Proforma invoices & invoices |
| `/admin/purchases` | Purchases |
| `/admin/customers` | Customers |
| `/admin/reports` | Reports |
| `/admin/users` | User management (admin) |
| `/admin/roles` | Roles & permissions (admin) |
| `/admin/settings` | Settings (admin) |

## Public API

Read-only endpoints used by the storefront. No authentication is required; only products
that are `ACTIVE`, sellable and published online are returned.

| Endpoint | Purpose |
|----------|---------|
| `GET /api/public/products` | Catalogue list (`search`, `categoryId`, `featured`, `limit`) |
| `GET /api/public/products/:id` | Single product |
| `GET /api/public/barcode/:code` | Product details by scanned barcode/SKU, no auth |
| `GET /api/public/categories` | Categories with published product counts |
| `GET /api/public/stats` | Catalogue totals |

## Barcode system

- Every product gets a unique barcode. Internal codes are valid EAN-13 values with
  the `200` in-store prefix; externally assigned EAN/UPC/Code 128 values are also
  accepted. If the barcode field is left blank, the server generates one from the
  SKU. `Generate missing barcodes` on the products page backfills older records.
- **Point of sale** (`/admin/sales`) accepts USB/Bluetooth keyboard-wedge scanners
  (they type the code and press Enter) and the in-app camera scanner. A lookup
  returns the product with its **current quantity on hand**, price and name before
  it is added to the cart.
- **Public lookup** (`/scan`) lets anyone scan or type a barcode without logging
  in. It returns customer-safe product information — name, image, SKU/barcode,
  description, category, brand, unit, batch/expiry, price and exact stock
  available. Cost price, supplier, warehouse and storage-location data stay
  staff-only.
- `Print` on a product row renders a printable barcode label with product name,
  SKU and price; the label dialog supports multiple copies.

## Invoicing

The staff console has a dedicated **Invoices & Proformas** page (`/admin/invoices`).

- **Proforma invoice** — a quotation sent before payment. It has a validity date and can
  later be converted into a real invoice.
- **Invoice** — a demand for payment with a due date. It can be issued, marked paid or
  cancelled.
- Documents are numbered automatically (`PRO-YYYY-NNNN` / `INV-YYYY-NNNN`) and keep a
  snapshot of the customer details at the time they were issued.
- Line items can reference catalogue products (price and unit prefill) or be free-text
  custom lines. Discounts and VAT are calculated server-side.
- PDF documents use the Midrock letterhead and can be downloaded or printed.
- Draft and cancelled documents can be deleted; issued/paid/converted records are locked.

Permissions are independent: `invoices.read`, `invoices.create`, `invoices.edit` and
`invoices.delete`. Granting invoice access also requires customer and product read access,
which the role editor adds automatically.

## Default Login

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@inventory.com` | `admin123` |
| Manager | `manager@inventory.com` | `manager123` |
| Staff | `staff@inventory.com` | `staff123` |

## Customer Portal & Payment Reminders

Customers can register at `/portal/register`, but a staff member must approve the
account from **Admin → Customers** before it can sign in at `/portal/login`.
Staff can also create a customer account directly by entering an email and password
in the customer dialog and ticking **Portal account active**. A seeded demo account is
available:

```text
customer@inventory.com / customer123
```

The portal shows only the signed-in customer's issued invoices, balances, PDF downloads
and in-app payment reminders. Overdue and due-soon invoices are highlighted.

Staff can open an issued invoice in **Admin → Invoices** and use the WhatsApp button to
generate a prefilled payment reminder. The reminder is saved against the invoice, and
the browser opens WhatsApp with the message ready to send. No WhatsApp API credentials
are required.

A daily Vercel Cron job calls `/api/cron/payment-reminders` at 06:00 UTC and creates
in-app reminders for issued invoices that are due within 7 days or overdue, at most
once per invoice per day. Set `CRON_SECRET` on Vercel so the cron endpoint is protected.

## Project Layout

```
client/src/site/        public storefront (layout, pages, three.js hero)
client/src/pages/       staff console pages
client/src/components/  shared UI and admin layout
server/src/routes/      API routes (including public.routes.ts)
server/src/seed*.ts     seed scripts
```
