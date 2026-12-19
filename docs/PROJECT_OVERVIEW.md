# QSH Store — Project Overview

## Project summary

QSH Store is a full-stack, multi-category e-commerce platform for Quick Solution Hub LLP. It provides a customer storefront and a separate administration portal, backed by a REST API and MongoDB.

This overview is intended for project and mentor review. It describes the implemented application structure; it is not, by itself, a formal sign-off that every requirement in the original SRS has passed acceptance testing. Current verification results and known limits are in the [test report](./TEST_REPORT.md).

## Main capabilities

### Customer storefront

- Browse categories, search and filter the catalog, and view product details, images, variants, stock information, prices, discounts, and reviews.
- Register and sign in, manage a customer account, and use password or OTP authentication flows.
- Maintain a shopping cart and wishlist, submit checkout details, and view order and tracking information.
- Access payment, returns/refunds, customer-support, FAQ, and policy pages.
- View promotional banners and subscribe to newsletter updates.

### Administration

- Manage products, categories, inventory, customers, orders, payments, refunds, and reviews.
- Access reports, support, audit history, user and role permissions, and store settings.

Administrative routes are protected by authentication and permission checks. Live payment, delivery, email, and SMS behavior depends on the corresponding provider credentials being configured.

## Architecture

```text
Customer or admin browser
        |
        +-- Next.js web application (port 3000)
                 |
                 +-- NestJS REST API (/api/v1, port 4000)
                          |
                          +-- Prisma Client
                          +-- MongoDB
                          +-- Optional payment, email, SMS, media, and shipping providers
```

MongoDB is accessed through Prisma. The deployment guide notes that a MongoDB replica set is required for operations that use transactions.

## Technology

- **Web:** Next.js 15, React 19, TypeScript, Tailwind CSS, and TanStack Query.
- **API:** NestJS 11, TypeScript, validation and transformation pipes, JWT-based access controls, and Swagger.
- **Data:** MongoDB with Prisma ORM.
- **Shared code:** `@qsh/shared` contains common schemas, types, permissions, and utilities used by the API and web workspaces.
- **Integrations:** Razorpay, SMTP email, MSG91 OTP/SMS, Cloudinary, and shipping providers are supported through configuration.
- **Repository:** npm workspaces managed from the repository root.

## Repository map

| Path | Responsibility |
| --- | --- |
| `apps/web` | Customer storefront and admin portal |
| `apps/api` | REST API, authentication, business logic, Prisma schema, and seed script |
| `packages/shared` | Shared types, validation schemas, permissions, and utilities |
| `infra` | Deployment-related infrastructure and database backup scripts |
| `docs` | Deployment, backup/restore, project overview, and test documentation |

## Local setup

### Prerequisites

- Node.js 20 or newer and npm 10 or newer (the deployment guide recommends Node.js 22 LTS).
- MongoDB configured as a replica set, either locally or through a hosted MongoDB service.
- Provider credentials only for integrations that should be exercised live.

### Start the application

1. Install dependencies from the repository root:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to the local API and web environment-file locations described in the [deployment guide](./DEPLOYMENT.md). Configure local values there; do not commit secrets.
3. Generate the Prisma client and synchronize the MongoDB schema:

   ```bash
   npm run prisma:generate -w @qsh/api
   npm run prisma:push -w @qsh/api
   ```

4. For a new development database only, initialize the seed data:

   ```bash
   npm run prisma:seed -w @qsh/api
   ```

   Review the seed script before running it against any database that contains data.

5. Start both applications:

   ```bash
   npm run dev
   ```

   The web application is served on port 3000 and the API on port 4000.

## Useful project commands

Run these commands from the repository root:

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run test:e2e -w @qsh/api
```

The current test and runtime-check results, including checks that are not covered by automated tests, are documented in the [test report](./TEST_REPORT.md).

## Operational and security notes

- Keep all API and provider secrets in local environment files or a secrets manager; never place real credentials in source control or project documentation.
- Do not use the development seed command against production without reviewing its effects.
- Configure real Razorpay, email, SMS, media, and shipping credentials before relying on live provider behavior.
- Refer to the [deployment guide](./DEPLOYMENT.md) for deployment configuration and the [backup/restore guide](./BACKUP_RESTORE.md) for database recovery procedures.
