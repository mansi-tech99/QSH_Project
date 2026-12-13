# QSH Store — Full-Stack E-Commerce Platform & Admin Dashboard

**Company:** Quick Solution Hub LLP (`quicksolutionhub.in`)  
**Architecture:** Decoupled Monorepo (`apps/web` Next.js App Router + `apps/api` NestJS REST API + `packages/shared`) backed by PostgreSQL (Prisma ORM) and Redis.

---

## Core Modules & Capabilities

### Customer Storefront (`apps/web`)
- **Discovery:** Editorial Light & Dark storefront, dynamic homepage sections (Hero banners, Categories, Featured, Best-Selling, Recommended, Latest, Special Offers, Discounted, Recently Viewed, Newsletter).
- **Catalog & Search:** Multi-facet filtering (price range, brand, rating, discount, availability, category, new arrivals), sorting, pagination, quick view modal, variant price/stock switching, PIN code delivery availability checker, and verified-purchase reviews.
- **Cart, Wishlist & Multi-Step Checkout:** Server-synced cart, coupon validation, GST calculation, shipping threshold rules, saved addresses, and Razorpay + COD payments with backend HMAC-SHA256 signature & webhook verification.
- **Orders, Tracking & Support:** 10-stage order lifecycle timeline, courier tracking (Shiprocket/Delhivery adapter), returns & refunds, customer profile, and support ticket portal.

### Admin Dashboard (`/admin/*`)
- **Security:** MFA-protected admin login, least-privilege RBAC roles & granular permissions, immutable security audit logs.
- **Operations:** Live database KPIs & Recharts analytics, no-code Product & Variant publishing with image upload, Category hierarchy, Inventory ledger & low-stock alerts, Order transitions & shipping assignment, Customer moderation, Payments & Refunds, Coupons, Reviews moderation, Support tickets, CMS Settings & Banners, and **Excel / CSV / PDF Report Exports** (including cost-based Profit Estimation).

---

## Quick Start (Local Development)

### 1. Start PostgreSQL & Redis (Docker)
```bash
docker compose -f infra/docker-compose.yml up -d
```

### 2. Configure Environment Variables
- Copy `.env.example` to `apps/api/.env` and `apps/web/.env.local`.
- Update `DATABASE_URL`, `REDIS_URL`, and optional third-party credentials.

### 3. Install, Migrate & Seed
```bash
npm install
npm run build -w @qsh/shared
npm run prisma:generate -w @qsh/api
npm run prisma:migrate -w @qsh/api
npm run prisma:seed -w @qsh/api
```

### 4. Run Development Servers
```bash
npm run dev
```
- **Storefront:** `http://localhost:3000`
- **Admin Console:** `http://localhost:3000/admin/login` (Seeded Super Admin: `admin@quicksolutionhub.in` / `QshAdmin@2026`)
- **REST API:** `http://localhost:4000/api/v1`
- **Swagger / OpenAPI Docs:** `http://localhost:4000/api/docs`

---

## External Integrations (Live vs Sandbox Transparency)
Check `GET /api/v1/health` or `/admin/settings` at any time to inspect active integration modes:
- **Razorpay:** Runs in documented sandbox test verification mode when `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are unset; uses live Razorpay SDK + HMAC verification when configured.
- **Cloudinary:** Uses local `/uploads` sandbox storage when `CLOUDINARY_*` credentials are unset; uploads directly to Cloudinary when configured.
- **Shiprocket / Delhivery:** Clearly flags `isSimulated: true` on tracking responses until live courier API credentials are supplied.
- **Email / SMS / FCM:** Logs sandbox deliveries cleanly when SMTP/SMS/FCM keys are unset.

---

## Testing
```bash
npm run test -w @qsh/shared
npm run test -w @qsh/api
npm run test:e2e -w @qsh/api
npm run typecheck -w @qsh/web
npm run build -w @qsh/web
```
