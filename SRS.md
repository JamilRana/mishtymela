# Software Requirements Specification (SRS)
## Mishty Mela POS & Shop Management System

**Version:** 1.0  
**Date:** 2026-12-07  
**Repository:** `shop-management-core` (`shop/` Web & API + `mobile/` Android POS)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, architectural, interface, environment setup, and deployment requirements for the **Mishty Mela POS & Shop Management System**. It serves as the authoritative reference for developers, operators, and release engineers maintaining the web back-office (`shop/`) and offline-capable Android POS application (`mobile/`).

### 1.2 Scope
The system provides end-to-end retail and sweet-shop operations across two synchronized clients backed by a shared PostgreSQL database:
- **Web Application & API (`shop/`):** Next.js 16 (App Router + Turbopack) multi-role back-office, web POS, treasury/daily cash reconciliation, inventory & QR labeling, orders, purchases, returns, payroll, financial reporting, encrypted cloud backups, and REST APIs for the mobile client.
- **Mobile Android POS (`mobile/`):** Expo SDK 58 / React Native 0.88 offline-first Android application with local SQLite caching, idempotent outbox synchronization, background sync, QR code camera scanning, and 58 mm thermal receipt printing (Classic Bluetooth SPP and Wi-Fi raw TCP).

### 1.3 Definitions & Acronyms
| Term | Meaning |
|---|---|
| **POS** | Point of Sale |
| **RBAC** | Role-Based Access Control |
| **SPP** | Bluetooth Serial Port Profile (Classic Bluetooth) |
| **ESC/POS** | Standard thermal receipt printer command protocol |
| **EAS** | Expo Application Services (cloud build & distribution) |
| **R8** | Android release bytecode shrinker and obfuscator |
| **Dhaka Time** | `Asia/Dhaka` (UTC+06:00), used for business day boundaries and daily cron scheduling |

---

## 2. Overall Description

### 2.1 System Perspective
```mermaid
flowchart LR
    Mobile["Android POS App\n(Expo SDK 58 + SQLite)"] -- "HTTPS + Bearer JWT\n(/api/mobile/*)" --> WebAPI["Next.js 16 Web & API\n(Vercel / Node.js)"]
    WebUI["Web Browser\n(Admin / Manager / Cashier)"] -- "HTTPS + Cookie Session\n(Server Actions & SSR)" --> WebAPI
    WebAPI -- "Prisma ORM\n(Pooled & Direct URLs)" --> DB[("Neon PostgreSQL")]
    WebAPI -- "AES-256-GCM Backups\n(/api/cron/backup)" --> Blob[("Vercel Blob Storage")]
    Mobile -- "Bluetooth SPP / TCP 9100" --> Printer["58 mm Thermal Printer"]
```

### 2.2 User Roles & Permissions (`Role` enum)
| Role | Web Access | Mobile Access | Key Restrictions |
|---|---|---|---|
| `OWNER` | Full access to all modules, settings, backups, staff, and reopening latest closed day | Full mobile POS, orders, operations, expenses, settings | — |
| `ADMIN` | Full access to all modules, backups, staff, voiding sales, and restore | Full mobile access | Cannot bypass owner-only closed-day reopen rules |
| `MANAGER` | `/pos`, `/products`, `/inventory`, `/finance`, `/profile` | POS, orders, operations, day open, expenses, cost prices | Cannot move money to/from Owner account; cannot access reports/settings/staff management |
| `CASHIER` | `/pos`, `/profile` | POS, orders, customer names/phones only | Cannot view cost prices, payroll, purchases, dues, customer balances, employee salaries, or process returns/expenses; server enforces catalog prices |
| `STAFF` | `/pos`, `/profile` | Same restricted permissions as `CASHIER` | Same restrictions as `CASHIER` |

### 2.3 Operating Environment
- **Web Server / Runtime:** Node.js `>= 22.13` (verified on `v24.20.0`), Next.js `16.4.6`, Prisma `6.x`
- **Database:** PostgreSQL (Neon serverless with pooled `DATABASE_URL` and direct `DIRECT_URL`)
- **Cloud Storage:** Vercel Blob (encrypted automated and manual backups)
- **Mobile Client:** Android (`minSdk 24`, `targetSdk 36`, `compileSdk 37`), Expo SDK `~58.1.1`, React Native `0.88.1`
- **Local Android Build Toolchain (if building locally):** JDK 17 (`/home/orion/.jdks/jdk-17.0.21.1+2`), Android SDK, Gradle `9.4.1`

---

## 3. System Architecture & Data Model

### 3.1 Web Application (`shop/`)
- **Routing & Auth Guard:** `shop/src/proxy.ts` enforces cookie-based JWT session validation on web pages and role-based route prefixes, while bypassing `/_next`, `/api/`, `/favicon.ico`, and static assets (API routes authenticate independently via Bearer JWT or `CRON_SECRET`).
- **Session Management:** `shop/src/lib/session.ts` signs and verifies JWTs using `AUTH_SECRET` (production fails closed at build/startup if `AUTH_SECRET` is missing or invalid). Every token includes `tokenVersion` verified against `User.tokenVersion` in PostgreSQL.
- **Database Access:** `shop/src/lib/prisma.ts` manages the shared `PrismaClient`.

### 3.2 Database Schema (`shop/prisma/schema.prisma`)
- **Enums:** `Role`, `ContactType`, `ProductType`, `MovementType`, `SaleStatus`, `OrderStatus`, `ReturnStatus`, `TxType`, `TxSource`, `AccountType`, `SessionStatus`.
- **Core Models:**
  - *Tenancy & Auth:* `Organization`, `User` (with `failedLogins`, `lockedUntil`, `tokenVersion`), `RateLimit`, `AuditLog`
  - *Catalog & Stock:* `Category`, `Brand`, `Unit`, `Product`, `StockMovement`, `InvoiceSequence`
  - *Trading:* `Sale`, `SaleItem`, `Purchase`, `PurchaseItem`, `Order`, `OrderItem`, `SalesReturn`, `SalesReturnItem`, `PurchaseReturn`
  - *CRM & HR:* `Contact`, `ContactLedger`, `PayrollRecord`
  - *Treasury & Hardware:* `Account`, `TxCategory`, `Transaction`, `DaySession`, `DayAccountClosing`, `PrinterSetting`

### 3.3 Mobile Offline Architecture (`mobile/`)
- **Local Persistence:** `expo-sqlite` (`mobile/src/db/database.ts`) stores the local snapshot JSON and an idempotent outbox queue (`ref_no`, retry/rejection state, 14-day retention for synced entries). All snapshot mutations are serialized through a lock (`snapshotMerge.ts`) to prevent concurrent overwrites.
- **Credential Storage:** `expo-secure-store` stores the Bearer JWT, expiration metadata (7-day inactivity / 30-day max refresh window), and configurable `apiUrl` (defaults to `https://shop-nu-opal.vercel.app`).
- **Sync Engine:** `mobile/src/services/syncEngine.ts` + `backgroundSync.ts` (`expo-background-task` & `expo-task-manager`) perform delta product pulls (with 1-minute overlap, daily full pull, and active-count fallback) and push queued offline mutations.

---

## 4. Functional Requirements

### 4.1 Authentication & Session Security
- **FR-01 (Web & Mobile Login):** Users authenticate with email and password. Passwords are verified with `bcryptjs`.
- **FR-02 (Lockout & Rate Limiting):** Accounts lock for 15 minutes after 5 consecutive failed attempts. Login endpoints enforce IP-based rate limiting (20 attempts per 15 minutes) persisted in `RateLimit`.
- **FR-03 (Global Session Revocation):** Changing/resetting a password (minimum 8 characters) or invoking **Sign out on all devices** (`signOutEverywhereAction` / `POST /api/mobile/auth/logout-all`) increments `User.tokenVersion`, invalidating all web and mobile sessions immediately.
- **FR-04 (Mobile Session Lifecycle):** Mobile sessions expire after 7 days of inactivity and cannot be refreshed past 30 days without re-entering credentials.

### 4.2 Point of Sale (POS) & Sales
- **FR-05 (Web & Mobile Checkout):** Support retail sales across payment accounts (Cash, bKash, Bank, etc.), part-paid sales, and credit sales.
- **FR-06 (Credit Sale Validation):** Credit sales require an associated customer (`Contact`). Anonymous credit sales are rejected.
- **FR-07 (Server-Side Price & Stock Enforcement):** For `CASHIER` and `STAFF` roles, the server overrides submitted item unit prices with authoritative catalog/wholesale prices. Stock rows are locked during sync; offline sales exceeding stock are accepted as facts and flagged in stock notes.
- **FR-08 (Voiding Sales):** `OWNER` and `ADMIN` can void sales; stock is restored immediately and a refund transaction dated today is recorded.

### 4.3 Inventory, Products & QR Labels
- **FR-09 (Catalog & Stock Movements):** Track retail products, raw materials, and packaging with `StockMovement` audit trails (`PURCHASE`, `SALE`, `ADJUSTMENT`, `PRODUCTION`, `ORDER_RESERVATION`, returns, voids).
- **FR-10 (QR Code Stickers):** `shop/src/lib/qr.ts` generates 18 mm square QR SVG stickers encoding product code or SKU, supporting ASCII and UTF-8 (Bengali) text.
- **FR-11 (QR & Hardware Scanner Input):** Mobile supports camera QR scanning (`expo-camera`, no audio/microphone permission); both web and mobile POS accept USB/Bluetooth keyboard-emulated scanners.

### 4.4 Orders, Purchases, Returns & Dues
- **FR-12 (Orders & Challans):** Create pre-orders with advance payments, reserve stock, convert deliveries to sales, and print challan slips.
- **FR-13 (Purchases & Returns):** Record supplier purchases, customer sales returns (`MANAGER`+ only), and supplier purchase returns with ledger updates.
- **FR-14 (Dues & Contacts):** Maintain customer receivables and supplier payables via `ContactLedger` (hidden from `CASHIER` on mobile pull and web queries).

### 4.5 Treasury, Daily Cash & Reporting
- **FR-15 (Day Session Open/Close):** Managers+ open the day with opening cash and close via the Close Day wizard (`DaySession`, `DayAccountClosing`), reconciling expected vs. counted balances.
- **FR-16 (Closed-Books Guard):** Entries cannot be backdated into a closed day session; mobile offline timestamps cannot be in the future or inside a closed period.
- **FR-17 (Transfers & Payroll):** Transfer funds between accounts (`MANAGER` cannot transfer to/from Owner accounts) and generate/disburse employee payroll.
- **FR-18 (Dashboard & Smart Alerts):** Display KPIs (Dhaka midnight day boundaries), low-stock alerts, and financial reports.

### 4.6 Mobile Offline Queue & Receipt Printing
- **FR-19 (Permanent Rejection Handling):** Permanently rejected outbox items (`permanent: true`) are parked under *Needs Attention* on the Today screen with the server reason and a Discard action. Logout warns when unsynced or attention-needed items exist.
- **FR-20 (Image-Based Thermal Printing):** Receipts are rendered on screen (`ReceiptSheet.tsx`), captured via `react-native-view-shot`, rasterized (`escposRaster.ts` + `fast-png`), and sent to 58 mm printers over Classic Bluetooth SPP (`react-native-bluetooth-classic`) or Wi-Fi raw TCP port `9100` (`react-native-tcp-socket`) so Bengali text prints accurately.

### 4.7 Backups & Restore
- **FR-21 (Encrypted Cloud Backups):** Daily cron (`/api/cron/backup` at `21:00 UTC` / `03:00` Dhaka time) and manual backups encrypt business data with AES-256-GCM (`BACKUP_ENCRYPTION_KEY`), exclude password hashes, and upload to Vercel Blob (retaining last 30).
- **FR-22 (Restore):** `OWNER`/`ADMIN` can restore from encrypted backups (validated against the configured Blob domain); restores all business tables including day sessions, closings, returns, and payroll.

---

## 5. External Interface Requirements

### 5.1 Web Pages (`shop/src/app/`)
- Public/Auth: `/`, `/login`
- Admin/Operations: `/dashboard`, `/pos`, `/sales`, `/orders`, `/products`, `/inventory`, `/purchases`, `/returns`, `/dues`, `/contacts`, `/finance`, `/payroll`, `/reports`, `/settings`, `/profile`

### 5.2 REST API Endpoints (`shop/src/app/api/`)
| Endpoint | Method | Auth | Purpose |
|---|---|---|---|
| `/api/mobile/auth/login` | `POST` | Public (rate-limited) | Email/password login returning Bearer JWT, user, organization |
| `/api/mobile/auth/refresh` | `POST` | Bearer JWT | Refreshes token within 30-day hard cap if `tokenVersion` matches |
| `/api/mobile/auth/logout-all` | `POST` | Bearer JWT | Increments `tokenVersion` to revoke all user sessions |
| `/api/mobile/sync/pull` | `GET` | Bearer JWT | Delta/full snapshot pull (role-filtered for cashiers) |
| `/api/mobile/sync/push` | `POST` | Bearer JWT | Idempotent batch mutation push with per-item acceptance/rejection |
| `/api/cron/backup` | `GET` | `Authorization: Bearer <CRON_SECRET>` | Automated encrypted database backup to Vercel Blob |

---

## 6. Non-Functional Requirements
- **Security:** Fail-closed `AUTH_SECRET` in production; AES-256-GCM backup encryption; strict organization scoping on every query and mutation; `tokenVersion` revocation; per-account + per-IP rate limiting; no microphone/unused permissions in mobile manifest.
- **Reliability:** Idempotency keys on sales and mobile outbox items; serialized SQLite snapshot updates; `withWorkManagerProguard.js` preserves `androidx.work.impl.WorkDatabase_Impl` under R8 release minification.
- **Localization & UI:** Full Bengali (`bn`) and English (`en`) UI support; light and dark themes on web; 44 px minimum touch targets on mobile POS controls.

---

## 7. Environment Setup Guide

### 7.1 Prerequisites
- **Node.js:** `>= 22.13` (tested on `v24.20.0`) and `npm`
- **Database:** Neon PostgreSQL (or PostgreSQL 15+)
- **For Local Android Builds (optional if using EAS Cloud):** JDK 17, Android SDK (`platform-tools` / `adb`), physical Android phone with USB Debugging (recommended over emulator on ≤16 GB RAM machines)
- **For EAS Cloud Builds:** Expo account & `eas-cli` (`npx eas-cli` or `npm i -g eas-cli`)

### 7.2 Web & API (`shop/`) Local Setup
1. **Install dependencies:**
   ```bash
   cd shop
   npm install
   ```
2. **Configure environment variables (`shop/.env`):**
   ```env
   DATABASE_URL="postgresql://USER:PASS@ep-xxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require"
   DIRECT_URL="postgresql://USER:PASS@ep-xxx.REGION.aws.neon.tech/neondb?sslmode=require"
   AUTH_SECRET="replace-with-openssl-rand-base64-48"
   CRON_SECRET="replace-with-openssl-rand-base64-32"
   BACKUP_ENCRYPTION_KEY="replace-with-openssl-rand-base64-32"
   BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
   ```
3. **Apply migrations & seed (fresh DB only):**
   ```bash
   npx prisma migrate deploy
   npm run db:seed   # Optional: creates demo logins (owner/manager/cashier@example.com / admin123)
   ```
4. **Verify & run:**
   ```bash
   npm run typecheck
   npx tsx scripts/test-printers-alerts.ts
   npm run build
   npm run dev       # Development: http://localhost:3000
   # or: npm run start  # Production preview: http://localhost:3000
   ```

### 7.3 Mobile App (`mobile/`) Setup
1. **Install dependencies:**
   ```bash
   cd mobile
   npm install
   ```
   *(Automatically runs `postinstall` -> `node scripts/patch-bt-classic.mjs`, which adds `buildFeatures { buildConfig = true }` to `react-native-bluetooth-classic` for AGP 8/9 compatibility.)*
2. **Verify TypeScript & unit tests:**
   ```bash
   npm run typecheck
   npm run test:mobile
   ```
3. **API Server URL:**
   - Default in `mobile/src/stores/authStore.ts` is `https://shop-nu-opal.vercel.app`.
   - Can also be changed at runtime via **"সার্ভার URL পরিবর্তন করুন"** on the login screen (note: Android release APKs block `http://` cleartext URLs; use `https://` in release/preview builds).
4. **Running on a Physical Phone via USB (local build):**
   ```bash
   cd mobile
   npx expo prebuild --clean --platform android
   JAVA_HOME=/path/to/jdk-17 PATH="/path/to/jdk-17/bin:$PATH" npx expo run:android
   ```
   *(If local port `8081` is occupied, start `npx expo start --port 8082` and map `adb reverse tcp:8081 tcp:8082`.)*

---

## 8. Deployment & Operations Guide

### 8.1 Database Migrations (Production)
Before deploying new web code that includes schema changes, apply migrations against the production `DIRECT_URL`:
```bash
cd shop
npx prisma migrate deploy
```

### 8.2 Web & API Deployment (Vercel)
1. **Vercel Project Settings:**
   - Connect Git repository (`JamilRana/mishtymela`, branch `main`).
   - Root Directory / Build config uses `shop/` and root `vercel.json` (which schedules `/api/cron/backup` at `0 21 * * *` UTC).
   - Connect **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`).
2. **Required Vercel Environment Variables (Production & Preview):**
   - `DATABASE_URL` (Neon pooled URL)
   - `DIRECT_URL` (Neon direct URL)
   - `AUTH_SECRET` (`openssl rand -base64 48` — **build fails if missing**)
   - `CRON_SECRET` (`openssl rand -base64 32`)
   - `BACKUP_ENCRYPTION_KEY` (`openssl rand -base64 32` — keep an offline copy)
   - `BLOB_READ_WRITE_TOKEN`
3. **Deploy:**
   - Push to `main` (auto-deploys) or run `npx vercel --prod` from `shop/`.
4. **Post-Deploy Verification:**
   - `GET https://<domain>/login` → `200`
   - `POST https://<domain>/api/mobile/auth/login` (empty body) → `400` JSON (`{"success":false,"error":"Email and password are required."}`) — confirms `proxy.ts` is not redirecting API routes.
   - `GET https://<domain>/api/cron/backup` (no auth) → `401`

### 8.3 Mobile App Build & Distribution (EAS Build)
`mobile/eas.json` defines three profiles: `development` (dev-client APK), `preview` (standalone internal APK), and `production` (Play Store `app-bundle`).

1. **Authenticate & initialize (first time):**
   ```bash
   cd mobile
   npx eas-cli login
   npx eas-cli init --account <expo-account>
   ```
2. **Build standalone Android APK (`preview`):**
   ```bash
   cd mobile
   npx eas-cli build --platform android --profile preview
   ```
   *(If building from an uncommitted working tree, prefix with `EAS_NO_VCS=1`.)*
3. **Distribute & Install:**
   - Download the `.apk` from the EAS build URL/QR code onto the Android device, or install over `adb`:
     ```bash
     adb install -r path/to/mishty-mela-pos.apk
     ```
   - `mobile/plugins/withWorkManagerProguard.js` automatically injects R8 keep rules for `androidx.work.impl.WorkDatabase_Impl` and `RoomDatabase` during EAS `prebuild` so release/preview APKs launch cleanly.

### 8.4 First-Time Production Checklist
1. If seeded with `npm run db:seed`, sign in as `owner@example.com` and immediately change all default passwords and emails.
2. Configure shop profile and thermal printer settings under **Settings**.
3. Run a manual backup in **Settings → Backups** and test restoring it to a staging database.
4. On the mobile APK, sign in, perform a test sale (online & offline), sync, and run a test receipt print.
