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
`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CRON_SECRET` and `GEMINI_API_KEY`
(optionally `GEMINI_MODEL`). `VERCEL=1` is provided by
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
| `/assistant` | AI seller & customer-service chat (no login) |
| `/checkout` | Cart checkout (customer sign-in required) |
| `/about` | Company background |
| `/contact` | Enquiry form — saved to the staff inbox and emailed |

### Staff console
| Path | Page |
|------|------|
| `/admin/login` | Staff sign-in |
| `/admin` | Dashboard |
| `/admin/ai` | AI assistants (role-based console) |
| `/admin/products` | Product management |
| `/admin/categories` | Categories |
| `/admin/suppliers` | Suppliers |
| `/admin/sales` | Point of sale |
| `/admin/sales/history` | Order history |
| `/admin/invoices` | Proforma invoices & invoices |
| `/admin/purchases` | Purchases |
| `/admin/customers` | Customers + pending portal registrations |
| `/admin/orders` | Online orders (confirm, prepare, fulfil, cancel) |
| `/admin/messages` | Contact inbox |
| `/admin/reports` | Business closing intelligence + sales, purchases and stock reports |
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
| `POST /api/public/contact` | Enquiry form (rate limited, validated) |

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

## AI assistants (Gemini)

The platform has two AI surfaces, both backed by Google Gemini and running **only on the
server** — the API key never reaches the browser.

### Configuring the key

Administrators can set the key from the UI: **Settings → AI Assistant**. Paste the key,
pick a model, and press **Save changes**. The key is verified against Gemini before it is
stored, so a typo is rejected instead of silently breaking every assistant. It is then
encrypted with AES-256-GCM (using `SETTINGS_ENCRYPTION_KEY`, falling back to `JWT_SECRET`)
and only ever returned to the browser as a masked hint such as `••••••••4f2a`.

The dropdown contains only text models with a Google AI **free tier** (checked against the
[model pricing pages](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)):
`gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite` and
`gemini-3.1-flash-lite`. Gemini 4 Carbon/Neon are paid-only, and Gemini 2.x models are
deprecated or shut down, so they are no longer offered. If a previous version saved one of
those retired IDs, saving in Settings automatically switches to the first free model that
actually responds to this key.

The environment remains a valid alternative, and is used whenever no key is stored:

```bash
GEMINI_API_KEY="<your Google AI Studio key>"
GEMINI_MODEL="gemini-3.5-flash-lite"   # optional, this is the free-tier default
```

A key saved in Settings takes precedence over the environment. **Remove stored key**
deletes the database override and falls back to the environment again.

`GET /api/health` reports `env.geminiApiKey` (boolean), the active `geminiModel` and
`geminiSource` (`database`, `environment` or `none`).

### Staff console — `/admin/ai`

Six read-only teammates, each with its own prompt, data scope and access rule:

| Role | What it does | Access |
|------|--------------|--------|
| Shop assistant | Low stock, shelf locations, best sellers, daily questions | any staff |
| Business partner | Strategy debate with management, growth options, profit leaks | any staff |
| Finance analyst | Receivables, overdue money, margins, cost price checks | `reports.view` or `invoices.read` |
| Store operations | Stock discrepancies, shrinkage, stock-count checklists | `products.read` |
| Staff & audit | Staff activity patterns and fair follow-ups | `users.read` |
| Investment & opportunity | Where extra capital or effort pays most | `reports.view` or `dashboard.full` |

Every answer is grounded in a live, read-only snapshot built by
`server/src/lib/ai-context.ts`: products and shelves, low/out of stock, top sellers,
purchase-vs-sale discrepancies, unpaid and overdue invoices, recent sales and purchases,
staff activity and derived opportunities. Each role receives only the sections it is
allowed to see, and the assistant is instructed that it cannot create, edit, pay or
delete anything.

### Public storefront — `/assistant`

An AI seller / customer-service agent for visitors. It only sees the published catalogue
(name, price, stock level, category, brand) and is instructed never to reveal cost
prices, margins, suppliers, warehouse locations or staff data. It recommends products,
answers availability and pricing questions, suggests alternatives for out-of-stock items,
and routes customers to the catalogue, barcode lookup, quote request or customer portal.
Replies follow the customer's language (English or Swahili). The endpoint is rate limited
(12 messages/minute per IP) because it is unauthenticated.

### API

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `GET /api/ai/roles` | staff JWT | Roles this user may use + suggestions |
| `POST /api/ai/staff/chat` | staff JWT | `{ role, message, history? }` → grounded answer |
| `GET /api/ai/public/status` | none | Public bot greeting and quick replies |
| `POST /api/ai/public/chat` | none (rate limited) | `{ message, history? }` → customer answer |
| `GET /api/settings/ai` | `settings.manage` | Masked key status, model, source |
| `PUT /api/settings/ai` | `settings.manage` | `{ apiKey?, model? }` → validates, then stores encrypted |
| `POST /api/settings/ai/test` | `settings.manage` | Checks a key against Gemini without saving |
| `DELETE /api/settings/ai` | `settings.manage` | Removes the stored override |

If no key is configured (neither stored nor in the environment), the staff console shows a
configuration notice and both chat endpoints return HTTP 503 instead of failing silently.

## Online orders

Customers sign in to the portal, add items to the cart from the storefront and check out at
`/checkout` with pickup or delivery. Orders move through
`PENDING → CONFIRMED → PREPARING → READY → COMPLETED`, or `CANCELLED` from any open state.

| Transition | Effect |
|------------|--------|
| `COMPLETED` | Deducts stock once and writes a `SALE` row to the stock ledger |
| `CANCELLED` | No stock movement; an already-completed order cannot be cancelled |

Stock is validated at checkout and again on completion. If a line is short at completion the
order still completes for what is available and the response reports `shortages`, so the
counter is never driven negative.

### Customer portal registrations

Self-registration creates the account with `isApproved = false`, and the customer is told to
wait for approval. `POST /customer-auth/login` returns **403 "Your account is still awaiting
staff approval"** until a staff member approves it in **Customers → Pending approvals**.
Approval requires a password to be set on the account.

## Shelf management

`Product.storageLocation` is treated as a first-class shelf code (e.g. `A1`, `B-02`,
`SHELF A1`) rather than free text.

| Surface | Behaviour |
|---------|-----------|
| `GET /api/products/shelves` | One entry per shelf: product count, units, low/out counts and contents |
| `GET /api/products?shelf=A1` | Exact shelf match (case-insensitive) |
| `GET /api/products?shelfSearch=B` | Partial match, for the shelf finder |
| `GET /api/products?unassigned=true` | Products with no shelf recorded |
| Products page | Shelf filter panel with counts; the Shelf column opens a shelf directly |

Receiving a purchase can set the shelf on the line item, so stock lands in the right place.

## Business closing report

`/admin/reports` opens on **Business Closing**, a daily-close calculation that also works for
a week, month, quarter, year or a custom date range. It compares the selected window with the
same-length window immediately before it (and a part-finished week with the same number of
elapsed days), then answers three questions: did the business make money, is cash improving,
and what needs attention next.

| Surface | Behaviour |
|---------|-----------|
| `GET /api/reports/intelligence?period=today\|yesterday\|week\|month\|quarter\|year` | Full report (`reports.view` required) |
| `GET /api/reports/intelligence?period=custom&from=2026-12-01&to=2026-12-08` | Inclusive custom range; invalid dates return 400 |
| On screen | Verdict, KPI deltas, hourly/daily/monthly chart, priority focus list, product movement, losses, receivables, shelves and staff sales |
| PDF / Print | A4 white-paper closing statement with the same figures, sign-off lines and page footer |

Revenue, cost of goods (current product cost), gross profit, purchases, cash movement, stock
losses and receivables all come from the same bundled SQL query, so the screen, API and PDF
cannot drift apart. Results are cached for 60 seconds and invalidated whenever a sale or
purchase is recorded.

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
