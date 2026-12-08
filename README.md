# Homental — npm Workspaces Monorepo (Security & Peace-of-Mind Platform)

**NestJS Modular Monolith** backend + dual **Next.js 16 RTL Persian**
frontends (`هومنتال` for customers & `هومنتال همکاران` for partners/staff) backed by shared
workspace packages. Phase 1 pilot: Smart Security Advisor & Snapp-like Dispatch in
**Mashhad** — designed to scale into a multi-city Super-App without rewriting the core.

## Workspace Architecture & Local Ports

| Workspace | Package | Role | Local Port |
|---|---|---|---|
| `apps/api` | `@homental/api` | NestJS + Prisma Modular Monolith API (`/api/v1`, `/docs`, `/health`, `/dispatch` WS) | `3000` |
| `apps/customer` | `@homental/customer` | Customer RTL Persian app (**«هومنتال»**) — auth storage `homental-customer-auth` | `3001` |
| `apps/partners` | `@homental/partners` | Role-gated Partner & Staff RTL Persian app (**«هومنتال همکاران»**) — auth storage `homental-partners-auth` | `3002` |
| `packages/shared` | `@homental/shared` | Shared domain/partner types, `UserRole` metadata, order states, Persian formatters, icons | — |
| `packages/ui` | `@homental/ui` | Shared Persian controls, dialogs, wallet views and PWA shell | — |
| `packages/api-client` | `@homental/api-client` | Typed `/api/v1` fetch client, single-flight refresh rotation, Socket.io hook, auth store factory | — |
| `packages/device-bridge` | `@homental/device-bridge` | Zero-dependency Capacitor/Web platform & hardware capability interfaces | — |

[Design system](docs/design-system/HOMENTAL_DESIGN_SYSTEM.md) · [Phase 13B.2 audit](docs/audits/PHASE_13B2_DESIGN_SYSTEM.md)

## Quick Start

Use Node.js 24 LTS and npm 11. CI and the Dockerfiles use Node.js 24.23.0
with npm 11.21.3. Install from the committed workspace lockfile with `npm ci`.

### Option A: Local Development (Infra in Docker, Apps via npm workspaces)

#### 1. Install Dependencies & Start Infrastructure (PostgreSQL+PostGIS & Redis)

```bash
npm ci
npm run infra:up              # postgis/postgis:16-3.4 on :5432, redis:7-alpine on :6379
```

#### 2. Configure & Start Backend (`apps/api` — `http://localhost:3000`)

```bash
cp .env.example .env          # DATABASE_URL, REDIS_URL, JWT secrets, CORS_ORIGINS, OTP_DEV_ECHO=true (dev)
npm run prisma:generate
npm run prisma:deploy         # apply all 5 migrations (schema + PostGIS triggers/indexes)
npm run prisma:seed           # Mashhad city, branch, technicians, sellers, service schemas, advisory rules
npm run dev:api               # API on http://localhost:3000 — Swagger at /docs — health at /health
```

#### 3. Start Customer & Partners Frontends (`:3001` & `:3002`)

```bash
cp apps/customer/.env.example apps/customer/.env.local
cp apps/partners/.env.example apps/partners/.env.local

npm run dev:customer          # Customer app «هومنتال» on http://localhost:3001
npm run dev:partners          # Partners/Staff app «هومنتال همکاران» on http://localhost:3002
```

### Option B — Local full-stack Docker

```bash
docker compose --profile fullstack up --build -d
docker compose --profile fullstack exec api npm run prisma:seed
```

This profile binds ports to loopback and runs the API in development mode.
It includes console SMS, simulated wallet credits, and property-media metadata fixtures.

Open **http://localhost:3001** («هومنتال») → choose a location (Path 1) or browse the 3 engineering
pillars (Path 2) → configure services (schema-driven) → watch the live readiness meter &
price range → review the Smart Brief → login with phone OTP (dev code echoed in dev mode)
→ register an address → **ثبت پرونده امنیتی و اعزام کارشناس**.

`OTP_DEV_ECHO=true` exposes login and handover codes in development and in staging with
`ALLOW_STAGING_PROVIDERS=true`. The sign-in dialog prefills an echoed code, and the technician portal offers code autofill for handover.

## Production configuration

Use `docker-compose.prod.yml` with a private environment file based on
`.env.production.example`. Set distinct signing keys, the PostgreSQL user,
password and database name, a matching `DATABASE_URL` with an encoded
password, and `REDIS_PASSWORD`. A hex Redis password works with the default connection URL.
Supply the public HTTPS origins and frontend build URLs. The data
network has no host ports. The three app ports bind to loopback for a TLS
reverse proxy. Set `TRUST_PROXY` to the IP addresses or CIDRs that can forward client IPs.
When load balancing Socket.IO, forward WebSocket upgrades and keep polling requests for one connection on the same replica.
The Compose migration service validates API configuration, applies committed migrations and runs `npm run prisma:bootstrap` before the API starts.

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
```

Production returns HTTP 503 for SMS-dependent login and handover, property
uploads, and wallet top-ups until those providers are integrated. `APP_ENV` defaults to
`NODE_ENV`, with `test` using development behavior. Swagger defaults off in production.
Set `BOOTSTRAP_SUPER_ADMIN_PHONE` to an Iranian mobile number in E.164 format to create
the first super administrator. Bootstrap fills missing entries and preserves existing configuration and catalog values.
See the
[Phase 13A audit](docs/audits/PHASE_13A_AUDIT.md) for release blockers.
The [Phase 13B.1R security audit](docs/audits/PHASE_13B1R_SECURITY_CLOSURE.md)
documents the API request limits. The [Phase 13B.2 audit](docs/audits/PHASE_13B2_DESIGN_SYSTEM.md)
records the latest runtime inventory and production release blockers.

## Server-hosted staging pilot

Create a private `.env.staging` from `.env.production.example` with separate signing keys,
databases, and public HTTPS URLs. Restrict access to the pilot network before enabling
OTP echo. Set the following values for first-time provisioning.

```dotenv
APP_ENV=staging
ALLOW_STAGING_PROVIDERS=true
ALLOW_STAGING_SEED=true
OTP_DEV_ECHO=true
```

```bash
docker compose -p homental-staging --env-file .env.staging -f docker-compose.prod.yml up -d --build --wait
```

The migration service loads the Mashhad pilot data and the five pilot roles listed below.
Set `ALLOW_STAGING_SEED=false` after provisioning to retain edits made during pilot testing.
Staging uses a simulated wallet top-up and a property-media stub that exercises presign
and completion with fixture URLs and metadata.

Customer maps default to OpenStreetMap tiles and ship with attribution. Set
`NEXT_PUBLIC_MAP_TILE_URL` before building to use a different OSM-compatible tile endpoint.
[OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

Finance staff can approve and reject withdrawal requests, then enter the bank reference
after a manual transfer. Warranty reserve disbursements credit the customer's wallet.
Freight disbursements credit the seller's wallet after the shipment and its escrow settle.

## Demo Walkthrough — Five-Role Mashhad Pilot Across Both Apps

Because `apps/customer` (`:3001`, key `homental-customer-auth`) and `apps/partners`
(`:3002`, key `homental-partners-auth`) run on separate ports with parameterized auth
storage keys, you can keep a customer session open on `:3001` simultaneously alongside
a partner/admin session on `:3002` (use separate browser profiles if testing multiple
partner roles simultaneously on `:3002`).

Seed data (after `npm run prisma:seed`) contains these Mashhad pilot phone numbers
(both canonical `+989...` and local `09...` formats work, with `devCode` echoed in dev mode):

| Role | App | Phone (local form) | Notes |
|---|---|---|---|
| Customer | `localhost:3001` | `+989120000020` (`09120000020`, سارا محمدی) | Wallet pre-charged ۵۰٬۰۰۰٬۰۰۰ تومان |
| Technician 1 | `localhost:3002` | `+989120000010` (`09120000010`, امیر کریمی) | ALARM + CCTV, rating ۴.۸ → `/technician` |
| Technician 2 | `localhost:3002` | `+989120000011` (`09120000011`, رضا احمدی) | ELECTRIC_SHUTTER + PARKING_JACK, rating ۴.۶ → `/technician` |
| Technician 3 | `localhost:3002` | `+989120000012` (`09120000012`, مهدی نوری) | All 4 skills, rating ۴.۹ → `/technician` |
| Seller | `localhost:3002` | `+989120000030` (`09120000030`, تأمین تجهیزات امنیتی مشهد) | CCTV offers, inbound shipments, supplier cases, wallet → `/seller` |
| Mashhad Branch Admin | `localhost:3002` | `+989120000002` (`09120000002`, حسین رضایی) | شعبه مرکزی مشهد — ۱۰٪ commission override → `/branch` |
| Super Admin | `localhost:3002` | `+989120000001` (`09120000001`, مدیر سامانه) | Full platform control & finance reserve dashboard → `/admin` |

1. **Technician (`http://localhost:3002`)**: login on `/` (redirects automatically to `/technician`)
   → pick **وکیل‌آباد** preset → toggle **آنلاین** so the tech is registered in Redis GEO and
   ready for live Socket.io dispatch offers.
2. **Customer (`http://localhost:3001`)**: open `/` → pick «فروشگاه / مغازه» → apply the one-click
   advisory («+ اعمال پیشنهاد») → continue to `/brief` → choose urgency «فوری» → login with OTP →
   set the package slider → register a Mashhad address → **ثبت پرونده امنیتی و اعزام کارشناس**.
   The invoice funds escrow at submit and `/order/[id]` shows the hold and dispatch status.
3. **Technician (`http://localhost:3002/technician`)**: the live offer card appears with a 30-second
   countdown (losing techs receive `OFFER_TAKEN` and dismiss immediately) → click **پذیرش سفارش**,
   then **شروع حرکت** → **رسیدم / شروع کارشناسی** → **تأیید تطابق محل و شروع کار**.
4. **Technician & Customer**: the technician records actual cable and duct measurements with
   photo references on `/technician`. Lower usage refunds the difference automatically. If usage
   is higher, the customer approves the difference in `http://localhost:3001/order/[id]` and
   charges the exact wallet shortfall.
5. **Technician (`http://localhost:3002/technician`)**: after metered reconciliation, enter the
   required hardware serial numbers, check both mandatory privacy checklist boxes, and select
   **صدور کد تحویل (OTP) برای مشتری** (`devHandoverOtp` shown in dev mode) → enter the 6-digit
   SMS code → **تکمیل تحویل، فعال‌سازی ضمانت و تسویه**.
6. **Customer (`http://localhost:3001`)**: `/warranties` displays the new `WR-YYYY-XXXXXX` Digital
   Warranty Certificate card (`daysRemaining` + serials) → submit a test claim (**ثبت تیکت خرابی ضمانت**);
   on `/order/[id]` submit a 1–5 star review, and review personal postings on `/wallet`.
7. **Branch Admin (`http://localhost:3002/branch`)**:
   - **صف سفارش‌ها**: filter `BRANCH_QUEUE` and send a five-minute invitation to an approved technician.
   - **مدیریت تکنسین‌ها**: view skills/rating/claim rate/online status, approve/suspend, or add a technician.
   - **رسیدگی به تیکت‌های ضمانت**: update claim status (`IN_REVIEW` / `APPROVED` / `RESOLVED` / `REJECTED`) with `resolutionNoteFa`.
8. **Super Admin (`http://localhost:3002/admin`)**:
   - **داشبورد مالی و صندوق ۵٪ ضمانت**: inspect `PLATFORM` balance, `restrictedReserve`, `restrictedFulfillment`, active Escrow, and per-branch dual-commission comparison.
   - **توسعه شهرها و نمایندگی‌ها**: launch/toggle cities and configure showroom partner branches & rate overrides.
   - **قوانین مشاوره هوشمند**: manage JSON-Logic rules live.
   - **تنظیمات داینامیک پلتفرم**: tune Surge cap (≤ ۱.۲۵), Urgency multipliers, Bundle tiers, Escrow split, and Dispatch scoring weights without redeploying.
9. **Technician Procurement (`http://localhost:3002/technician/supply`)**: add a CCTV item to the
   cart, review the partner price and bike/car estimate, then fund the order from the technician wallet.
10. **Seller (`http://localhost:3002/seller`)**: mark shipments dispatched and confirm delivery;
    handle technician returns, exchanges, repairs, and technical guidance in the after-sales tab.

## Repository Layout

```
├── package.json                  npm workspaces root scripts
├── tsconfig.base.json            Shared strict TypeScript baseline
├── docker-compose.yml            postgres + redis (+ fullstack: api, customer, partners)
├── ARCHITECTURE.md               17 locked invariants + monorepo module map
├── apps/
│   ├── api/                      NestJS + Prisma Modular Monolith (:3000)
│   │   ├── prisma/               schema.prisma (PostGIS), seed.ts, 5 migrations
│   │   ├── src/                  config, common, infrastructure, core + vertical modules
│   │   ├── test/                 E2E & architectural boundary tests
│   │   └── Dockerfile            Multi-stage Node 24 Alpine NestJS image
│   ├── customer/                 Next.js 16 App Router — Customer RTL Persian UI «هومنتال» (:3001)
│   └── partners/                 Next.js 16 App Router — Role-gated Partner & Staff UI «هومنتال همکاران» (:3002)
└── packages/
    ├── shared/                   @homental/shared
    ├── ui/                       Shared frontend components and shell behavior
    ├── api-client/               @homental/api-client
    └── device-bridge/            @homental/device-bridge
```

## Workspace Commands (Root)

| Command | Purpose |
|---|---|
| `npm run dev:api` / `dev:customer` / `dev:partners` | Start API (`:3000`), Customer (`:3001`), or Partners (`:3002`) in dev mode |
| `npm run build:api` / `build:customer` / `build:partners` / `build:all` | Production builds per app or all apps |
| `npm run lint:api` / `lint:customer` / `lint:partners` / `lint:all` | ESLint across workspaces |
| `npm run typecheck:packages` | Run `tsc --noEmit` across `packages/*` |
| `npm run test:api:unit` | Run unit and module-boundary tests without live services |
| `npm run test:api:integration` | Run integration and E2E suites with disposable services and required URLs |
| `npm run test:api` | Discover all API suites. Infrastructure-dependent suites require the test URLs to run |
| `npm run test:frontend` | Run Chromium regression tests and focused WebKit tests against both standalone builds |
| `npm run prisma:validate` / `generate` / `migrate` / `deploy` / `seed` | Prisma CLI targeting `apps/api/prisma/schema.prisma` |
| `npm run infra:up` / `down` | PostgreSQL+PostGIS & Redis Docker lifecycle |

The [CI workflow](.github/workflows/ci.yml) provisions independent disposable
test databases, migrates each one, seeds the seller fixture, then runs the
integration suite with explicit database and Redis URLs. Use the same fixture
layout for local integration runs.

Both portals use React 19 and Tailwind 3. Development and production builds
select Webpack explicitly. Next.js 16 checks TypeScript during the build.
Run `npm run lint:all` separately to run ESLint across the API and both portals.
CI and the frontend Docker builders enforce the CLI lint checks.

```bash
npm run build:customer
npm run build:partners
npx --no-install playwright install chromium webkit
npm run test:frontend
```

The browser tests start both packaged standalone servers. CI installs Chromium
and WebKit with their Linux dependencies. WebKit covers deep links and PWA
behavior. Native packaging and physical-device checks have their own verification.
See the [Phase 13B.1 audit](docs/audits/PHASE_13B1_MODERNIZATION.md) for the
verified platform versions, test results, and remaining release blockers.

## Key Invariants (see ARCHITECTURE.md for the full 17)

- Money is **BigInt Toman**; surge/urgency apply ONLY to labor+dispatch, never hardware.
- 100% schema-driven: `uiSchema`, `pricingSchema`, `advisoryRules` live in PostgreSQL JSONB.
- Dispatch locking is **per-order** (`dispatch:order:lock:{id}`, SET NX PX + Lua release).
- Managed escrow (Phase 11A–11C): three-part invoice funded at submit, zero-markup `partnerPrice` hardware pass-through (`sellerAppFeeFlat` default 0 in Mashhad), strict `500 bps` (5%) warranty reserve on realized `SERVICE_PACKAGE` isolated in `restrictedReserve`, freight in `restrictedFulfillment`, confidential platform commission, and `Branch` rate overrides winning over `PlatformConfig['escrow.split']`.
- Handover gate: serials + privacy checklist + customer OTP → warranty + escrow, atomically.
