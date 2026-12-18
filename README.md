# The Missing Spare Part

A hyperlocal B2B industrial spare-parts discovery, request, and procurement platform connecting factories, industrial dealers, repair workshops, and platform administrators to reduce avoidable production downtime.

## Core Capabilities

- **Role-Based Access & Dual-Capability Organisations (`FR-01`, `FR-02`)**: Businesses can operate as a Buyer, Supplier (Factory Supplier, Industrial Dealer, Repair Shop), or both, with credential reset and team member role management.
- **Business Verification & 5-Dimension Trust Model (`FR-03`, Section 8)**: Clearly separates Business Identity verification, Product Provenance evidence (invoices, batch/test certificates), Condition (`New`, `Used`, `Refurbished/Repaired`, `Surplus/Unused`, `Unknown`), Technical Compatibility (`Exact Identifier Match` vs `Suggested Match`), and Stock Accuracy (`stockConfirmedAt` timestamps and stale-stock warnings).
- **Inventory Management & CSV/XLSX Import (`FR-04`, `FR-05`)**: Manual listing creation/editing/pausing/archiving, 1-click stock confirmation, `Request-Only` private surplus stock, safety-critical flags, explicit `Unknown` field markers, and spreadsheet import with downloadable templates, row-level validation preview, inline fixes, and partial commit.
- **Deterministic Search & No-Map Proximity (`FR-06`, `FR-07`, Section 7)**: Ranks exact manufacturer part numbers first, then cross-references/SKUs, category-specific critical technical attributes, equipment/keyword similarity, stock freshness, approximate PIN-based km distance (without an interactive map), and supplier response reliability. Exact street addresses remain protected until an enquiry is accepted.
- **Urgent Spare-Part Requests & Automated Alerts (`FR-08`, Section 9)**: Normal and Urgent requests evaluate both public and `Request-Only` inventory and alert matching suppliers with match confidence labels.
- **Supplier Enquiries, Atomic Stock Reservations & Order Tracking (`FR-09` – `FR-14`)**: Enquiries support clarification threads, rejection, and explicit acceptance (confirming quantity, condition, price, and reservation window). Acceptance executes inside an atomic SQLite `BEGIN IMMEDIATE` transaction to prevent negative stock or overselling, automatically releases expired/cancelled reservations, and tracks fulfilment through `Ready for Pickup/Dispatch`, `Completed`, `Disputed`, and transaction-linked reviews.
- **Admin Console & Immutable Audit Trail (`FR-15`, `FR-16`, Section 13)**: Verification queue, report/dispute moderation, support ticket queue, account/listing moderation, live pilot success metrics, background automation triggers, and filterable `audit_events`.
- **Contact Us – Platform Support (`FR-17`)**: Public `/contact` page linked in navigation and footer with support desk hours/email/phone, category-based ticket submission, rate limiting & spam honeypot, reference number generation (`MSP-SUP-...`), privacy notice, and routing to the Admin Support Queue.
- **Contact Supplier, Optional Verified Channels & External Google Maps Directions (`FR-18`, `FR-19`, `FR-20`)**: Listing-linked enquiries with `Normal`, `Urgent`, and `Critical` urgency levels and supplier fulfilment options; opt-in verified Call, Email, and WhatsApp channels respecting supplier privacy settings; and external Google Maps directions links shown only when an approved destination exists (with no embedded interactive map).

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Lucide Icons, Socket.IO Client (`client/`)
- **Backend**: Node.js (`v25+`), Express 5, built-in `node:sqlite` (`DatabaseSync` with WAL mode & transactions), Socket.IO, `xlsx`, `multer`, `jsonwebtoken`, `helmet`, `express-rate-limit` (`server/`)

## Project Structure

```text
├── package.json            # Root scripts (dev, build, start, seed, test:api)
├── scripts/dev.mjs         # Runs API and Vite client concurrently
├── server/
│   ├── src/
│   │   ├── index.js        # Express + Socket.IO server & periodic automations
│   │   ├── db.js           # SQLite schema & transaction helper
│   │   ├── constants.js    # Categories, critical attributes, conditions, PIN areas
│   │   ├── seed.js         # Peenya/Bengaluru industrial cluster pilot dataset
│   │   ├── routes/         # auth, organisations, listings, requests, enquiries, uploads, notifications, admin
│   │   └── utils/          # auth, matching, audit, notifications, reservations
│   └── tests/api.test.js   # End-to-end API integration test suite
└── client/
    ├── vite.config.js      # Vite + /api, /uploads, /socket.io proxy
    └── src/
        ├── App.jsx
        ├── context/AuthContext.jsx
        ├── components/     # Navbar, ModalDialog, TrustBadges
        └── pages/          # Landing, Auth, Search, PartDetail, BuyerDashboard, SupplierDashboard, Requests, Enquiries, Inventory, Profile, AdminConsole
```

## Getting Started

### Prerequisites
- Node.js `>= 22.5` (tested on `v25.8.2` with built-in `node:sqlite`)
- npm

### Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### Seed Pilot Dataset
```bash
npm run seed
# Or reset and re-seed:
npm run seed -- --force
```

### Run in Production Mode (Single Server on Port 4000)
```bash
npm run build
npm start
```
Open [http://localhost:4000](http://localhost:4000).

### Run in Development Mode (Hot Reload)
```bash
npm run dev
```
- Frontend Vite dev server: `http://localhost:5173`
- Backend API server: `http://localhost:4000`

### Run API Integration Tests
```bash
npm run test:api
```

### Deploy to Vercel
This repository includes [vercel.json](vercel.json) and [api/index.js](api/index.js) configured to build `client/` (`client/dist`) and serve `/api/*` via a Vercel Serverless Function.
1. Import `jiyasarkar582-ops/Spare-Parts-Platform` into Vercel (`Framework Preset: Other` or auto-detected via `vercel.json`), or deploy with the Vercel CLI (`vercel --prod`).
2. Set environment variable `MSP_JWT_SECRET` in Vercel Project Settings.
3. Note: In Vercel Serverless mode (`VERCEL=1`), SQLite writes to `/tmp/msp.sqlite` (auto-seeded on cold start, ephemeral across instances) and notifications fall back to polling instead of WebSockets.

## Pilot Demo Accounts
All seeded demo accounts use password `PilotDemo#2026` (one-click sign-in buttons are available on `/login`):
- `buyer@apexprecision.in` — *Apex Precision Manufacturing* (`buyer`, `factory_supplier`, Verified)
- `supplier@kaveribearings.in` — *Kaveri Industrial Bearings & Drives* (`dealer`, `buyer`, Verified)
- `repairs@shaktielectro.in` — *Shakti Electro-Mechanical Repairs* (`repair_shop`, Verified)
- `ops@bharathauto.in` — *Bharath Auto Components* (`buyer`, `factory_supplier`, Under Review)
- `admin@missingsparepart.in` — *Platform Operations* (`admin`, `buyer`, Verified)
