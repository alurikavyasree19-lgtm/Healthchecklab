# HealthCheck Labs — Blood Test Booking & Diagnostic Platform

**Tagline:** *Your Health. Our Priority.*

HealthCheck Labs is a full-stack diagnostic testing and lab management platform built with React, TypeScript, Express, SQLite (`better-sqlite3`), and PDFKit. Patients can browse diagnostic blood tests and preventive health packages, book home sample collection or lab center visits with doctor selection, complete Razorpay Test Mode / Demo Payment checkouts, check live test result statuses by Patient Name & Email ID (or Booking ID), and download verified diagnostic PDF reports and booking receipts. Dedicated portals allow doctors to manage patient sample dispatches and publish biomarker reports, while lab administrators oversee catalog items, bookings, doctor logins, revenue analytics, and notifications.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons, Chart.js (`react-chartjs-2`)
- **Backend:** Node.js, Express.js, Zod validation, `express-rate-limit`, Multer (authenticated file uploads), PDFKit (diagnostic PDF reports & booking receipts)
- **Database & Optional ODM:**
  - **SQLite (`better-sqlite3`):** Zero-config relational persistence (`data/diagnostics.db`) with WAL mode, foreign keys, query indexes, and transactional booking/payment workflows.
  - **MongoDB / Mongoose (`src/server/mongooseModels.ts`):** Optional ODM schema integration activated automatically when `MONGODB_URI` is provided.
- **Security & Auth:** JWT (`jsonwebtoken`) with separate scoped tokens for diagnostic report downloads and booking receipts, `bcryptjs` password hashing, role-based access control (`user` / `doctor` / `admin`), atomic admin claim & payment verification transactions, PII redaction on unauthenticated lookups, rate limiting, and structured JSON error handling.
- **Payments & Storage:** Razorpay Test Mode (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`) with built-in Demo Payment Simulator fallback, plus optional Cloudinary (`CLOUDINARY_*`) remote PDF report storage.

---

## Core Modules & Portals

### 1. Public Storefront & Diagnostic Catalog
- **Home & About (`HomePage`, `AboutPage`):** Searchable blood test hero, featured diagnostic panels, preventive health packages, sample collection workflow, FAQs, and laboratory contact directory.
- **Blood Tests Directory & Detail (`TestsPage`, `TestDetailsPage`):** Filter by category, fasting status, and price range; sort by popularity, price, or name; inspect parameter counts, sample requirements, and turnaround times.
- **Health Packages (`PackagesPage`):** Compare curated preventive panels with included test breakdowns and one-click booking.

### 2. Customer Portal (`/dashboard`) & Test Results (`/results`)
- **Authentication:** Sign up, Sign in (with Remember Me), profile updates, saved addresses CRUD, and password updates.
- **Booking & Checkout (`BookingFlowPage`, `PaymentPage`, `BookingConfirmationPage`):** Cart drawer with quantity controls, Home Sample Collection vs. Lab Center visit, real-time slot capacity validation, consulting doctor assignment, Razorpay Test Mode / Demo Payment checkout, and downloadable Booking Receipt PDF.
- **Test Results Lookup (`TestResultsPage`):** Check results without logging in using **Patient Name + Email ID** (or **Booking ID + Contact**) to see completion status (`It's completed` / `Pending`), clinical summary (`Normal` / `Needs Doctor Review`), patient view status, biomarker table, and direct **Download PDF** actions for both the diagnostic report and booking receipt.

### 3. Doctor Portal (`/doctor` & `/doctor/login`)
- **Scoped Patient Dispatches (`DoctorPortalPage`):** Seeded doctors sign in with their dedicated credentials (default dev password: `Doctor@123`, or credentials provisioned in Admin) to view only patients dispatched to them, advance collection statuses (`accepted_by_doctor`, `sample_collected`), and upload or publish structured biomarker reports.

### 4. Lab Admin Portal (`/admin` & `/admin/login`)
- **Analytics & Operations (`AdminDashboardPage`):** Chart.js analytics, revenue and collection KPIs, catalog CRUD (categories, blood tests, health packages), booking stage management, doctor dispatch & credential provisioning, doctor report inspection, user account status management, report publishing/visibility controls, payment audit logs, and broadcast notifications.
- **Admin Access:** Uses `ADMIN_PASSCODE` if set in environment variables, or provides a one-time atomic first-run Admin Setup flow when no administrator exists yet.

---

## Project Structure

```text
├── server.ts                        # Express API + Vite dev middleware / static production server (Port 3000)
├── vercel.json                      # Vercel Vite build & SPA rewrite configuration
├── postman_collection.json          # Importable Postman v2.1 API collection
├── .env.example                     # Environment variable template
├── src/
│   ├── server/
│   │   ├── db.ts                    # SQLite schema, indexes, migrations & seeded catalog/doctors/scenarios
│   │   ├── auth.ts                  # JWT auth, role middleware & scoped report/receipt tokens
│   │   ├── pdf.ts                   # PDFKit diagnostic report & booking receipt generators
│   │   ├── routes.ts                # REST API routes with Zod validation & SQLite transactions
│   │   └── mongooseModels.ts        # Optional MongoDB Atlas Mongoose schemas
│   ├── context/AppContext.tsx       # App state, auth session, cart, notifications & client routing
│   ├── lib/api.ts                   # Fetch wrapper & authenticated PDF download helpers
│   ├── components/                  # Navbar, Footer, CartDrawer, StatusBadge
│   └── pages/                       # Home, About, Tests, TestDetails, Packages, Results, Auth, Booking, Payment, Confirmation, User, Doctor & Admin pages
```

---

## Local Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```

Optional environment variables in `.env`:
- `JWT_SECRET`: Secret key for signing JWTs (an ephemeral secret is generated in dev if omitted).
- `ADMIN_PASSCODE`: Optional passcode for admin login; if unset, first-run Admin Setup creates the initial admin account.
- `DEMO_DOCTOR_PASSWORD`: Optional password override for seeded doctors (defaults to `Doctor@123` in dev).
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Optional Razorpay Test Mode credentials.
- `MONGODB_URI`: Optional MongoDB Atlas connection string.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Optional Cloudinary upload credentials.
- `CORS_ORIGIN`: Allowed frontend origin when hosting the frontend separately (e.g., your Vercel URL).
- `VITE_API_BASE_URL`: Backend API origin when hosting the React SPA separately on Vercel (leave empty when serving frontend + backend together).

### 3. Run Locally
```bash
# Start full-stack Express + Vite dev server on http://localhost:3000
npm run dev

# Type-check and build production frontend bundle
npm run lint
npm run build
```

---

## Deploying to Vercel

This project includes `vercel.json` and a Vercel Serverless API handler (`api/index.ts`) so both the Vite frontend and `/api/*` Express endpoints deploy together out of the box on Vercel:

1. Push this repository to GitHub.
2. Import the repository at [vercel.com/new](https://vercel.com/new). Vercel automatically reads `vercel.json` (`Build Command: npm run build`, `Output Directory: dist`, `/api/*` -> `api/index.ts`).
3. Set `JWT_SECRET` in Vercel Environment Variables (plus optional `ADMIN_PASSCODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `CLOUDINARY_*`, `MONGODB_URI`).
4. Click **Deploy**.

> **Note on Persistence:** On Vercel Serverless Functions, SQLite writes to `/tmp` (ephemeral across cold starts). For long-term persistent database and file storage in production, either configure `MONGODB_URI` / `CLOUDINARY_*`, or host the Express server on a persistent Node service (such as Render or Railway) and set `VITE_API_BASE_URL` on Vercel to point to that backend URL.

