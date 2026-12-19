# QSH Store — Production Deployment Guide

## 1. Prerequisites
- Ubuntu 24.04 LTS server (4 vCPU, 8 GB RAM, 100 GB SSD recommended)
- Node.js 22 LTS, MongoDB 7+ replica set (or MongoDB Atlas), Nginx, Certbot (Let's Encrypt SSL)

## 2. Environment Setup
1. Copy `.env.example` to `apps/api/.env` and `apps/web/.env.local`.
2. Populate strong 64-char random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `CSRF_SECRET`, `MFA_ENCRYPTION_KEY`.
3. On the API host (Render), set `ALLOWED_ORIGINS` to the exact storefront origin, without a trailing slash (for example, `https://qsh-project.vercel.app`). Separate multiple allowed origins with commas. Redeploy the API after changing this setting.
4. Configure live credentials for:
   - `DATABASE_URL` (MongoDB replica set or Atlas connection string)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `SHIPROCKET_EMAIL` / `DELHIVERY_API_TOKEN`
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`
   - `SENTRY_DSN`

## 3. Database Migration & Initial Seed
```bash
npm ci
npm run build -w @qsh/shared
npm run prisma:generate -w @qsh/api
npm run prisma:push -w @qsh/api
npm run prisma:seed -w @qsh/api # Initial roles, permissions, and super admin
```

MongoDB does not use Prisma Migrate. `prisma db push` synchronizes indexes and the Prisma data model; ensure the MongoDB deployment is a replica set because API operations use transactions. PostgreSQL data is not transferred by this change and must be exported/imported separately if needed.

## 4. Build & Start Services
```bash
npm run build -w @qsh/api
npm run build -w @qsh/web
# Run with PM2 or systemd:
# API: node apps/api/dist/src/main.js (Port 4000)
# Web: npm run start -w @qsh/web (Port 3000)
```

## 5. Nginx & SSL
1. Copy `infra/nginx/qsh-store.conf` to `/etc/nginx/sites-available/qsh-store`.
2. Enable site symlink and obtain TLS certificate via `sudo certbot --nginx -d quicksolutionhub.in -d www.quicksolutionhub.in`.
3. Configure Razorpay webhook URL in Razorpay Dashboard to `https://quicksolutionhub.in/api/v1/payments/webhook/razorpay`.
