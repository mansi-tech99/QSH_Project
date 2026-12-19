:::writing{variant="document" id="63821"}
# QSH Store – Full-Stack E-Commerce Platform

**Developed for:** Quick Solution Hub LLP  
**Website:** [quicksolutionhub.in](https://quicksolutionhub.in)  
**Project Type:** Full-Stack E-Commerce Website & Admin Dashboard  
**Architecture:** Decoupled Monorepo  
**Database:** MongoDB  
**ORM:** Prisma  

---

## 1. Project Overview

QSH Store is a modern, scalable, full-stack e-commerce platform designed to provide a smooth online shopping experience for customers and efficient store management for administrators.

The platform includes a customer-facing storefront and a secure admin dashboard. Customers can browse products, search and filter items, manage their cart and wishlist, place orders, make payments, and track deliveries.

Administrators can manage products, categories, inventory, orders, customers, payments, coupons, reviews, reports, and website content through a centralized dashboard.

The system uses a shared REST API and MongoDB database to manage data consistently across the platform.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | NestJS, Node.js |
| API | REST API |
| Database | MongoDB |
| ORM | Prisma |
| UI Styling | Tailwind CSS |
| Charts | Recharts |
| Payments | Razorpay |
| Image Storage | Cloudinary |
| Shipping | Shiprocket / Delhivery |
| Authentication | JWT, MFA, RBAC |
| API Documentation | Swagger / OpenAPI |
| Testing | Jest, E2E Testing |
| Version Control | Git & GitHub |
| Deployment | Vercel / Render / MongoDB Atlas |

## 3. Project Architecture

The project follows a decoupled monorepo structure.

```text
QSH-STORE/
│
├── apps/
│   ├── web/                 # Next.js Storefront & Admin Dashboard
│   │   ├── app/
│   │   │   ├── (store)/     # Customer Storefront
│   │   │   └── admin/       # Admin Dashboard
│   │   ├── components/
│   │   ├── hooks/
│   │   └── lib/
│   │
│   └── api/                 # NestJS REST API
│       ├── src/
│       │   ├── auth/
│       │   ├── users/
│       │   ├── products/
│       │   ├── categories/
│       │   ├── cart/
│       │   ├── wishlist/
│       │   ├── orders/
│       │   ├── payments/
│       │   ├── coupons/
│       │   ├── reviews/
│       │   ├── inventory/
│       │   ├── shipping/
│       │   └── reports/
│       └── prisma/
│
├── packages/
│   └── shared/              # Shared Types & Utilities
│
├── infra/                   # Docker & Infrastructure
│   └── docker-compose.yml
│
├── .env.example
├── package.json
└── README.md
```

*Note: This structure represents the intended organization. Keep folder names aligned with the actual repository.*

## 4. Main Features

### 4.1 Customer Storefront

- Modern light and dark storefront design.
- Dynamic homepage banners and promotional sections.
- Product categories and subcategories.
- Featured, best-selling, recommended, and latest products.
- Product search with filters and sorting.
- Product details with images and variants.
- Variant-based pricing and stock availability.
- PIN code delivery availability checker.
- Verified-purchase product reviews.
- Recently viewed products.
- Newsletter subscription.

### 4.2 Shopping Cart & Checkout

- Add, update, and remove cart products.
- Server-synchronized shopping cart.
- Wishlist management.
- Coupon code validation.
- GST calculation.
- Shipping charges and free-shipping rules.
- Saved delivery addresses.
- Multi-step checkout.
- Razorpay online payments.
- Cash on Delivery (COD).
- Secure payment verification.

### 4.3 Orders & Customer Support

- Order placement and management.
- 10-stage order lifecycle timeline.
- Shipment tracking integration.
- Return and refund requests.
- Customer profile management.
- Address management.
- Order history.
- Support ticket portal.
- Order and delivery notifications.

### 4.4 Admin Dashboard

The admin dashboard provides centralized control over store operations.

| Module | Functionality |
|---|---|
| Dashboard | Sales, orders, revenue and performance analytics |
| Products | Create, update, delete and publish products |
| Variants | Manage product sizes, colors, prices and stock |
| Categories | Manage parent categories and subcategories |
| Inventory | Stock tracking and low-stock alerts |
| Orders | View and update customer orders |
| Shipping | Assign shipments and manage tracking |
| Customers | Customer information and moderation |
| Payments | Payment records and transaction status |
| Refunds | Manage refund requests |
| Coupons | Create and manage discount codes |
| Reviews | Moderate customer reviews |
| Support | Manage customer support tickets |
| CMS | Manage banners and website content |
| Reports | Export Excel, CSV and PDF reports |
| Settings | Configure store and integration settings |
| Audit Logs | Track administrative activities |

### 4.5 Security

- Secure admin authentication.
- Multi-factor authentication (MFA).
- Role-Based Access Control (RBAC).
- Granular permission management.
- JWT-based authentication.
- Password hashing.
- Payment signature verification.
- Razorpay webhook verification.
- Input validation and API protection.
- Administrative security audit logs.

## 5. External Integrations

| Integration | Purpose |
|---|---|
| Razorpay | Online payment processing |
| Cloudinary | Product image storage |
| Shiprocket | Shipping and delivery |
| Delhivery | Courier and tracking |
| Email Service | Order and account notifications |
| SMS Service | OTP and order notifications |
| Firebase Cloud Messaging | Push notifications |

### Integration Modes

The platform supports sandbox and live integration modes.

- **Razorpay:** Uses test verification when credentials are unavailable and live verification when valid credentials are configured.
- **Cloudinary:** Uses local upload storage when Cloudinary credentials are unavailable.
- **Shipping:** Uses simulated tracking until live courier credentials are configured.
- **Email, SMS and FCM:** Uses sandbox logging when the respective credentials are unavailable.

**Important:** Sandbox or simulated operations do not represent successful live payments, actual courier bookings, or delivered notifications.

Check the health endpoint or admin settings to inspect the configured integration modes.

## 6. Prerequisites

Install the following tools before starting development:

- Node.js (LTS recommended)
- npm
- Git
- Docker Desktop
- MongoDB Compass (optional)
- VS Code
- Postman (optional)

## 7. Quick Start – Local Development

### Step 1: Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd QSH-STORE
```

### Step 2: Start MongoDB

```bash
docker compose -f infra/docker-compose.yml up -d mongodb
```

The local MongoDB service is configured to initialize a single-node replica set.

### Step 3: Configure Environment Variables

Copy the environment example file:

```bash
cp .env.example apps/api/.env
cp .env.example apps/web/.env.local
```

On Windows, you can copy these files manually.

Update the required environment variables in both application folders.

Example configuration:

```env
DATABASE_URL="mongodb://localhost:27017/qsh_store?replicaSet=rs0"

JWT_SECRET="your_secure_jwt_secret"

RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""

CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
```

Use the actual variable names defined by the project. Never commit real secrets or production credentials to GitHub.

### Step 4: Install Dependencies

```bash
npm install
```

### Step 5: Generate Shared Package

```bash
npm run build -w @qsh/shared
```

### Step 6: Generate Prisma Client

```bash
npm run prisma:generate -w @qsh/api
```

### Step 7: Synchronize Database Schema

```bash
npm run prisma:push -w @qsh/api
```

### Step 8: Seed Initial Data

```bash
npm run prisma:seed -w @qsh/api
```

### Step 9: Start Development Servers

```bash
npm run dev
```

## 8. Local Development URLs

| Service | URL |
|---|---|
| Customer Storefront | http://localhost:3000 |
| Admin Login | http://localhost:3000/admin/login |
| REST API | http://localhost:4000/api/v1 |
| Swagger Documentation | http://localhost:4000/api/docs |
| API Health Check | http://localhost:4000/api/v1/health |

## 9. Database & MongoDB

QSH Store uses MongoDB as its primary database, with Prisma ORM for database access.

The application manages data related to:

- Users and authentication
- Products and product variants
- Categories and subcategories
- Shopping carts and wishlists
- Customer addresses
- Orders and order items
- Payments and refunds
- Coupons and discounts
- Product reviews
- Inventory records
- Shipping and tracking
- Support tickets
- Notifications
- Banners and CMS settings
- Administrative audit logs

**MongoDB transactions:** MongoDB transactions require a replica-set deployment. The local Docker configuration provides a single-node replica set. For production, use MongoDB Atlas or another properly configured replica-set deployment.

**Database migration:** Moving from PostgreSQL to MongoDB creates a new MongoDB database. Existing PostgreSQL data is not transferred automatically.

## 10. Testing

Run the following commands to verify the project.

### Shared Package Tests

```bash
npm run test -w @qsh/shared
```

### Backend Tests

```bash
npm run test -w @qsh/api
```

### Backend End-to-End Tests

```bash
npm run test:e2e -w @qsh/api
```

### Frontend Type Checking

```bash
npm run typecheck -w @qsh/web
```

### Frontend Production Build

```bash
npm run build -w @qsh/web
```

## 11. Deployment

The application can be deployed using the following services.

| Component | Suggested Platform |
|---|---|
| Frontend | Vercel |
| Backend API | Render |
| Database | MongoDB Atlas |
| Image Storage | Cloudinary |
| Payment Gateway | Razorpay |
| Shipping | Shiprocket / Delhivery |

### Deployment Steps

1. Push the latest source code to GitHub.
2. Create a production MongoDB Atlas database.
3. Deploy the NestJS backend API.
4. Configure production environment variables.
5. Generate and synchronize the Prisma client and database schema as required.
6. Deploy the Next.js frontend.
7. Configure the frontend API URL.
8. Configure payment and shipping credentials.
9. Test authentication, checkout, payments, orders, and admin operations.
10. Verify the production health endpoint.

**Production Security:** Change all default credentials, use strong secrets, configure HTTPS, restrict database access, and disable development-only settings.

## 12. Environment & Security Guidelines

- Never upload `.env` files to GitHub.
- Keep API secrets on the backend.
- Use separate credentials for development and production.
- Validate all incoming API requests.
- Verify payment signatures on the backend.
- Verify payment webhooks before updating order status.
- Apply permissions to protected admin operations.
- Use HTTPS in production.
- Regularly back up the production database.
- Avoid exposing customer information in logs.

## 13. Project Deliverables

- Complete frontend source code.
- Complete backend source code.
- Shared package source code.
- MongoDB database configuration.
- Admin dashboard.
- REST API documentation.
- Environment configuration example.
- Test cases and test results.
- Installation and deployment documentation.
- GitHub repository.
- Project screenshots.
- Deployment links.

## 14. Future Enhancements

- Android mobile application.
- Advanced product recommendations.
- AI-powered product search.
- Advanced sales analytics.
- Automated marketing notifications.
- Multiple payment and shipping providers.
- Multi-vendor marketplace capabilities.

## 15. Important Notes

- The customer storefront and admin dashboard use the same backend API.
- Both interfaces share the same MongoDB database.
- Live integrations require valid third-party credentials.
- Sandbox and simulated services must be clearly identified.
- Actual production readiness depends on successful testing, security configuration, and live integration verification.

---

## Developed For

**Quick Solution Hub LLP**  
Website: https://quicksolutionhub.in

**Project:** QSH Store – Full-Stack E-Commerce Platform & Admin Dashboard

**Technology:** Next.js • NestJS • TypeScript • MongoDB • Prisma

---

*This README provides the project overview, setup instructions, architecture, features, testing commands, and deployment guidance.*
:::#   Q S H _ P r o j e c t  
 #   Q S H _ P r o j e c t  
 