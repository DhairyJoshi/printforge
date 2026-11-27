# PrintForge

A custom, transaction-driven web-to-print platform built for multi-division print manufacturing across **six specialist divisions**:

1. **Labels & Stickers** (`labels-stickers`) — Die-cut vinyl, circle badges, rounded labels, contour bleed
2. **Race & Event Numbers** (`race-event-numbers`) — Variable-data Tyvek bibs with CSV merge & auto-fit typography
3. **MTB Boards** (`mtb-boards`) — Rigid polypropylene handlebar number plates
4. **Stamps** (`stamps`) — 600 DPI laser-engraved rubber & self-inking workshop stamps
5. **Trophies** (`trophies`) — Engraved cast acrylic & walnut event awards
6. **Laser-Cut Work** (`laser-cut-work`) — 1:1 vector-accurate panels, stencils & industrial nameplates

---

## System Architecture

```mermaid
flowchart LR
    User["Visitor / Customer / Admin"] --> NextUI["Next.js 16 App Router UI"]

    subgraph WebApp["apps/web (Next.js + React + Tailwind CSS v4)"]
        NextUI --> Storefront["Storefront & 6-Division Hub"]
        NextUI --> Configurator["Live Millimeter Configurator"]
        NextUI --> Studio["Konva Web-to-Print Designer"]
        NextUI --> Dashboards["Customer Dashboard & Admin Console"]
        NextUI --> API["Route Handlers (/api/v1 & /api/webhooks)"]
    end

    subgraph Domain["packages/domain"]
        Pricing["Pricing & Volume Tiers (INR + 18% GST)"]
        Fitting["Zone Bounds & opentype.js Fitting"]
        Pipeline["Role Permissions & Proof Gate"]
        Accounting["Xero Invoice Snapshot Builder"]
    end

    subgraph PrintEngine["Server Print Engine (apps/web/src/server/print-engine)"]
        Fonts["Bundled TTF Fonts (Space Grotesk, IBM Plex Sans, JetBrains Mono)"]
        Renderer["PDFKit + pdf-lib + Resvg + sharp"]
        CsvMerge["PapaParse CSV Merge + ZIP Packager"]
    end

    subgraph Infra["Supabase & External Services"]
        DB[("Postgres + Drizzle ORM (@printforge/db)")]
        Storage[("Supabase Storage Buckets")]
        Auth["Supabase Auth (SSR + Proxy)"]
        Stripe["Stripe Checkout & Webhooks"]
        Resend["Resend Transactional Email"]
    end

    API --> Domain
    API --> PrintEngine
    API --> DB
    API --> Storage
    NextUI --> Auth
    API --> Stripe
    API --> Resend
```

---

## Order, Proof & Print-File Workflow

```mermaid
sequenceDiagram
    actor Customer
    participant Studio as Konva Studio / Configurator
    participant API as Next.js API + Domain
    participant Stripe as Stripe Checkout
    participant DB as Supabase Postgres & Storage
    participant Admin as Production Console
    participant Engine as Server Print Engine

    Customer->>Studio: Configure size (mm), material, qty & compose artwork
    Studio->>DB: Upload canvas logos / artwork / CSV to customer-uploads
    Customer->>API: POST /api/v1/checkout/session
    API->>API: Validate print-zone bounds & compute INR + 18% GST quote
    API->>DB: Create quote order + Xero DRAFT invoice JSON
    API->>Stripe: Create Checkout Session
    Stripe-->>Customer: Hosted Payment Page

    Stripe->>API: POST /api/webhooks/stripe (payment succeeded)
    API->>DB: Capture payment, promote Xero to AUTHORISED, create Proof v1 & locked PrintJob
    API-->>Customer: Order confirmation email (Resend)

    Customer->>API: Inspect & Approve Proof v1 (or Request Changes)
    alt Changes Requested
        API->>DB: Mark Proof v1 changes_requested, move order to artwork
        Admin->>API: POST /api/v1/admin/orders/[id]/proofs (upload Proof v2)
    else Proof Approved
        API->>DB: Mark Proof approved, unlock PrintJob (queued), move order to production
        Admin->>API: POST /api/v1/admin/print-jobs/[orderItemId]/run
        API->>Engine: Render bleed-sized PDF, DPI PNG, or per-row CSV ZIP
        Engine->>DB: Upload to production-outputs (OrderID_ProductType_Date_Output)
        Admin->>API: Download signed PDF / PNG / ZIP & advance to completed
    end
```

---

## Order Pipeline State Machine

```mermaid
stateDiagram-v2
    [*] --> quote: Checkout session created
    quote --> proof: Stripe webhook captures payment (Proof v1 queued)
    quote --> order: Order recorded
    order --> artwork: Prepress artwork stage
    artwork --> proof: Admin publishes Proof vN
    proof --> artwork: Customer requests changes
    proof --> production: Customer approves proof (PrintJob unlocked)
    production --> completed: Admin marks job complete (Email alert)
    completed --> [*]
```

---

## Database Schema (ERD)

Schema defined in [`packages/db/src/schema.ts`](packages/db/src/schema.ts) with Row-Level Security and storage policies in [`packages/db/supabase/rls_and_buckets.sql`](packages/db/supabase/rls_and_buckets.sql).

```mermaid
erDiagram
    profiles ||--o{ organization_members : belongs_to
    organizations ||--o{ organization_members : has_members
    organizations ||--o{ saved_designs : owns
    organizations ||--o{ orders : places
    divisions ||--o{ products : contains
    divisions ||--o{ gallery_items : showcases
    products ||--o{ product_templates : defines
    products ||--o{ saved_designs : configures
    products ||--o{ order_items : ordered_as
    orders ||--o{ order_items : includes
    orders ||--o{ order_events : logs
    order_items ||--o{ proofs : versioned_by
    order_items ||--o| print_jobs : outputs
    saved_designs |o--o{ order_items : reused_in
    proofs |o--o| print_jobs : unlocks
```

---

## Monorepo Structure

```text
PrintForge/
├── apps/web/                        # Next.js 16 + Tailwind v4 web application
│   ├── assets/fonts/                # Bundled TTFs (Space Grotesk, IBM Plex Sans, JetBrains Mono)
│   ├── public/gallery/              # Division specimen photography
│   └── src/
│       ├── app/                     # App Router pages & /api/v1 + /api/webhooks handlers
│       ├── components/              # Storefront, Configurator, Konva Designer, Dashboard, Admin, UI
│       ├── lib/                     # Auth redirect helpers & Supabase SSR/browser clients
│       └── server/                  # Catalog snapshot, Stripe client, Resend, Invoice PDF, Print Engine
├── packages/
│   ├── domain/                      # Pure business logic, Zod schemas, pricing, fitting, pipeline, Xero
│   └── db/                          # Drizzle ORM schema, queries, seed, env loader & Supabase RLS SQL
├── tests/e2e/                       # Playwright end-to-end specs
├── .env.example                     # Environment variable template
├── turbo.json                       # Turborepo task graph
└── vitest.config.ts                 # Monorepo Vitest runner config
```

---

## Routes & API Endpoints

### Pages
| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Boutique-industrial storefront, 6-division hub, live price calculator, work gallery |
| `/divisions/[slug]` | Public | Division details, product specs & gallery specimens |
| `/configure/[slug]` | Public | Full millimeter configurator (`w`, `h`, `material`, `orientation`, `quantity`) |
| `/design/[slug]` | Public / Auth | Distraction-free Konva web-to-print studio, templates, logo upload, CSV merge & artwork upload |
| `/gallery` | Public | Filterable production work gallery |
| `/login`, `/signup`, `/verify-email` | Public | Supabase Auth split-panel flows with email verification |
| `/dashboard` | Customer / Admin | Saved designs (reload, update, delete), order history, proof review, GST invoices, 1-click reorder |
| `/settings/user`, `/settings/app` | Customer / Admin | Profile, workspace name, GSTIN billing details, light/dark appearance |
| `/admin` | Admin only | Production queue, stage advancement, proof-gate indicators, print-file generation & downloads, users, catalog |

### API Routes
- **Catalog & Pricing**: `GET /api/v1/catalog`, `POST /api/v1/pricing/quote`
- **Designs & Uploads**: `GET / POST /api/v1/designs` (create & in-place update), `DELETE /api/v1/designs/[id]`, `POST /api/v1/uploads/artwork`, `POST /api/v1/uploads/csv`
- **Checkout, Orders & Proofs**: `POST /api/v1/checkout/session`, `POST /api/webhooks/stripe`, `GET /api/v1/orders/[id]/invoice`, `POST /api/v1/orders/[id]/reorder`, `POST /api/v1/proofs/[id]/approve`, `POST /api/v1/proofs/[id]/request-changes`
- **Profile**: `PATCH /api/v1/profile`
- **Admin**: `GET /api/v1/admin/jobs`, `POST /api/v1/admin/orders/[id]/advance`, `POST /api/v1/admin/orders/[id]/proofs`, `POST /api/v1/admin/print-jobs/[orderItemId]/run`, `GET /api/v1/admin/print-jobs/[orderItemId]/download`, `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/[id]`, `PATCH /api/v1/admin/products/[id]`

---

## Local Development Setup

### Prerequisites
- **Node.js 22+** (tested on Node 24)
- **pnpm 12.23.0**
- A **Supabase** project (Auth + Postgres + Storage)
- **Stripe** test keys & webhook secret (optional for storefront/designer; required for checkout)
- **Resend** API key (optional; emails log & skip gracefully if unconfigured)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` into `apps/web/.env.local` and fill in your credentials:
```bash
cp .env.example apps/web/.env.local
```

Key variables:
- `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- `DATABASE_URL`
- `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000`)
- `STORE_CURRENCY`, `STORE_TAX_LABEL`, `STORE_TAX_RATE` (`INR`, `GST`, `0.18`)
- `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL`

### 3. Push Schema, Apply RLS & Seed Database
Run [`packages/db/supabase/rls_and_buckets.sql`](packages/db/supabase/rls_and_buckets.sql) inside the **Supabase SQL Editor**, then push Drizzle schema and seed all 6 divisions, products, templates, and gallery items:
```bash
pnpm db:push
pnpm db:seed
```

### 4. Start Development Server
```bash
pnpm dev
```
Open `http://localhost:3000`.

---

## Verification & Testing

```bash
pnpm typecheck   # Run TypeScript checks across @printforge/domain, @printforge/db, and web
pnpm test        # Run Vitest unit & route handler tests
pnpm lint        # Run ESLint across web
pnpm build       # Run production Next.js Turbopack build
pnpm test:e2e    # Run Playwright E2E specs (tests/e2e/)
```

---

## Production Deployment Notes
1. Set `NEXT_PUBLIC_APP_URL` to your production domain (for example `https://printforge.dhairyjoshi.tech`).
2. In **Supabase Auth → URL Configuration**, add `<APP_URL>/auth/callback` to Redirect URLs and update Site URL.
3. In **Stripe Webhooks**, register `<APP_URL>/api/webhooks/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
4. If deploying behind Nginx, set `client_max_body_size 30M;` so 25 MB artwork uploads are not rejected with `413`.
