🛒 QSH Store
Full-Stack E-Commerce Platform & Admin Dashboard

A modern, scalable online store with a customer storefront and a secure admin dashboard, built for Quick Solution Hub LLP.

Show Image Show Image Show Image Show Image Show Image Show Image

Features · Tech Stack · Getting Started · Testing · Deployment

📑 Table of Contents
Overview
Features
Tech Stack
Architecture
External Integrations
Prerequisites
Getting Started
Local URLs
Database
Testing
Deployment
Security Guidelines
Deliverables
Roadmap
Contact
📖 Overview

QSH Store gives customers a smooth shopping experience and gives administrators efficient control over store operations.

Customers can browse products, search and filter, manage a cart and wishlist, place orders, pay online or by Cash on Delivery, and track deliveries.
Administrators can manage products, categories, inventory, orders, customers, payments, coupons, reviews, reports, and website content from one dashboard.

Both interfaces use the same REST API and the same MongoDB database, which keeps data consistent across the whole platform.

✨ Features
🛍️ Customer Storefront
Modern light and dark storefront design
Dynamic homepage banners and promotional sections
Categories and subcategories
Featured, best-selling, recommended, and latest products
Product search with filters and sorting
Product details with images and variants
Variant-based pricing and stock availability
PIN code delivery availability checker
Verified-purchase product reviews
Recently viewed products
Newsletter subscription
🧾 Cart & Checkout
Add, update, and remove cart items
Server-synchronized shopping cart
Wishlist management
Coupon code validation
GST calculation
Shipping charges and free-shipping rules
Saved delivery addresses
Multi-step checkout
Razorpay online payments and Cash on Delivery (COD)
Secure payment verification
📦 Orders & Customer Support
Order placement and management
10-stage order lifecycle timeline
Shipment tracking integration
Return and refund requests
Customer profile, address management, and order history
Support ticket portal
Order and delivery notifications
🧑‍💼 Admin Dashboard
Module Functionality
Dashboard Sales, orders, revenue, and performance analytics
Products Create, update, delete, and publish products
Variants Manage sizes, colors, prices, and stock
Categories Manage parent categories and subcategories
Inventory Stock tracking and low-stock alerts
Orders View and update customer orders
Shipping Assign shipments and manage tracking
Customers Customer information and moderation
Payments Payment records and transaction status
Refunds Manage refund requests
Coupons Create and manage discount codes
Reviews Moderate customer reviews
Support Manage customer support tickets
CMS Manage banners and website content
Reports Export Excel, CSV, and PDF reports
Settings Configure store and integration settings
Audit Logs Track administrative activity
🔐 Security
Secure admin authentication with JWT
Multi-factor authentication (MFA)
Role-Based Access Control (RBAC) with granular permissions
Password hashing
Payment signature and Razorpay webhook verification
Input validation and API protection
Administrative security audit logs
🧰 Tech Stack
Layer Technology
Frontend Next.js, React, TypeScript
Backend NestJS, Node.js
API REST API
Database MongoDB
ORM Prisma
Styling Tailwind CSS
Charts Recharts
Payments Razorpay
Image Storage Cloudinary
Shipping Shiprocket / Delhivery
Authentication JWT, MFA, RBAC
API Docs Swagger / OpenAPI
Testing Jest, E2E testing
Version Control Git & GitHub
Deployment Vercel / Render / MongoDB Atlas
🏗️ Architecture

QSH Store is a decoupled monorepo.

text
QSH-STORE/
│
├── apps/
│ ├── web/ # Next.js storefront & admin dashboard
│ │ ├── app/
│ │ │ ├── (store)/ # Customer storefront
│ │ │ └── admin/ # Admin dashboard
│ │ ├── components/
│ │ ├── hooks/
│ │ └── lib/
│ │
│ └── api/ # NestJS REST API
│ ├── src/
│ │ ├── auth/
│ │ ├── users/
│ │ ├── products/
│ │ ├── categories/
│ │ ├── cart/
│ │ ├── wishlist/
│ │ ├── orders/
│ │ ├── payments/
│ │ ├── coupons/
│ │ ├── reviews/
│ │ ├── inventory/
│ │ ├── shipping/
│ │ └── reports/
│ └── prisma/
│
├── packages/
│ └── shared/ # Shared types & utilities
│
├── infra/ # Docker & infrastructure
│ └── docker-compose.yml
│
├── .env.example
├── package.json
└── README.md

Note: This shows the intended organization. Keep folder names aligned with the actual repository.

🔌 External Integrations
Integration Purpose
Razorpay Online payment processing
Cloudinary Product image storage
Shiprocket Shipping and delivery
Delhivery Courier and tracking
Email service Order and account notifications
SMS service OTP and order notifications
Firebase Cloud Messaging Push notifications
Sandbox vs. Live Modes

Each integration runs in sandbox or live mode depending on the credentials you configure.

Integration Without credentials (sandbox) With valid credentials (live)
Razorpay Test verification Live payment verification
Cloudinary Local upload storage Cloud image storage
Shipping Simulated tracking Live courier tracking
Email / SMS / FCM Sandbox logging Real notifications

⚠️ Important: Sandbox or simulated operations are not successful live payments, actual courier bookings, or delivered notifications.

Check the health endpoint or admin settings to see which integration modes are active.

✅ Prerequisites
Node.js (LTS recommended)
npm
Git
Docker Desktop
MongoDB Compass (optional)
VS Code
Postman (optional)
🚀 Getting Started

1. Clone the repository
   bash
   git clone <YOUR_GITHUB_REPOSITORY_URL>
   cd QSH-STORE
2. Start MongoDB
   bash
   docker compose -f infra/docker-compose.yml up -d mongodb

The local MongoDB service is configured as a single-node replica set, which is required for transactions.

3. Configure environment variables
   bash
   cp .env.example apps/api/.env
   cp .env.example apps/web/.env.local

On Windows, copy these files manually. Then update the required variables in both folders.

env
DATABASE_URL="mongodb://localhost:27017/qsh_store?replicaSet=rs0"

JWT_SECRET="your_secure_jwt_secret"

RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""

CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""

Use the actual variable names defined in .env.example. Never commit real secrets or production credentials to GitHub.

4. Install dependencies
   bash
   npm install
5. Build the shared package
   bash
   npm run build -w @qsh/shared
6. Generate the Prisma client
   bash
   npm run prisma:generate -w @qsh/api
7. Sync the database schema
   bash
   npm run prisma:push -w @qsh/api
8. Seed initial data
   bash
   npm run prisma:seed -w @qsh/api
9. Start the development servers
   bash
   npm run dev
   🌐 Local URLs
   Service URL
   Customer Storefront http://localhost:3000
   Admin Login http://localhost:3000/admin/login
   REST API http://localhost:4000/api/v1
   Swagger Docs http://localhost:4000/api/docs
   API Health Check http://localhost:4000/api/v1/health
   🗄️ Database

QSH Store uses MongoDB with Prisma ORM. The database holds:

Users and authentication
Products and variants
Categories and subcategories
Carts and wishlists
Customer addresses
Orders and order items
Payments and refunds
Coupons and discounts
Product reviews
Inventory records
Shipping and tracking
Support tickets
Notifications
Banners and CMS settings
Administrative audit logs

Transactions: MongoDB transactions need a replica-set deployment. The local Docker setup provides one. In production, use MongoDB Atlas or another properly configured replica set.

Migration note: Moving from PostgreSQL to MongoDB creates a new database. Existing PostgreSQL data is not transferred automatically.

🧪 Testing
Purpose Command
Shared package tests npm run test -w @qsh/shared
Backend unit tests npm run test -w @qsh/api
Backend end-to-end tests npm run test:e2e -w @qsh/api
Frontend type check npm run typecheck -w @qsh/web
Frontend production build npm run build -w @qsh/web
☁️ Deployment
Component Suggested Platform
Frontend Vercel
Backend API Render
Database MongoDB Atlas
Image Storage Cloudinary
Payment Gateway Razorpay
Shipping Shiprocket / Delhivery
Deployment checklist
Push the latest source code to GitHub.
Create a production MongoDB Atlas database.
Deploy the NestJS backend API.
Configure production environment variables.
Generate the Prisma client and sync the database schema as required.
Deploy the Next.js frontend.
Set the frontend API URL.
Configure payment and shipping credentials.
Test authentication, checkout, payments, orders, and admin operations.
Verify the production health endpoint.

🔒 Production security: Change all default credentials, use strong secrets, enforce HTTPS, restrict database access, and disable development-only settings.

🛡️ Security Guidelines
Never upload .env files to GitHub.
Keep API secrets on the backend only.
Use separate credentials for development and production.
Validate all incoming API requests.
Verify payment signatures on the backend.
Verify payment webhooks before updating order status.
Apply permission checks to all protected admin operations.
Use HTTPS in production.
Back up the production database regularly.
Avoid exposing customer information in logs.
📦 Deliverables
[x] Complete frontend source code
[x] Complete backend source code
[x] Shared package source code
[x] MongoDB database configuration
[x] Admin dashboard
[x] REST API documentation (Swagger / OpenAPI)
[x] Environment configuration example
[x] Test cases and results
[x] Installation and deployment documentation
[x] GitHub repository
[ ] Project screenshots
[ ] Deployment links
🗺️ Roadmap
[ ] Android mobile application
[ ] Advanced product recommendations
[ ] AI-powered product search
[ ] Advanced sales analytics
[ ] Automated marketing notifications
[ ] Multiple payment and shipping providers
[ ] Multi-vendor marketplace capabilities
📝 Important Notes
The storefront and admin dashboard share the same backend API and MongoDB database.
Live integrations require valid third-party credentials.
Sandbox and simulated services must always be clearly identified.
Production readiness depends on successful testing, security configuration, and live integration verification.
📬 Contact

Developed for Quick Solution Hub LLP

Project: QSH Store, Full-Stack E-Commerce Platform & Admin Dashboard

Stack: Next.js • NestJS • TypeScript • MongoDB • Prisma

⭐ Built with care for Quick Solution Hub LLP ⭐
