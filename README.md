<p align="left">
  <img src="./docs/assets/logo.svg" alt="PulseBoard — MERN Stack Uptime & Incident Tracker" width="360" />
</p>

# PulseBoard — Uptime & Incident Tracker (MERN Stack)

[![CI](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml/badge.svg)](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](https://nodejs.org/)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-pulse--board--telemetry.vercel.app-000000.svg?logo=vercel)](https://pulse-board-telemetry.vercel.app/)

A full-stack **MERN** (**MongoDB, Express.js, React.js, Node.js**) uptime monitoring and automated incident-tracking web application built for the **Frigga Cloud — Software Developer Intern** technical assessment.

- **Live Deployed App (Vercel):** https://pulse-board-telemetry.vercel.app/
- **Public GitHub Repository:** https://github.com/manishmotirale/frigga-project
- **AI Pair-Programming Tool Used:** [Code0 VS Code Extension (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)

---

## Table of Contents

1. [Project Name & Description](#1-project-name--description)
2. [Features & Functionality (Mandatory Core vs. Optional Enhancements)](#2-features--functionality-mandatory-core-vs-optional-enhancements)
3. [Technologies Used (MERN Stack)](#3-technologies-used-mern-stack)
4. [Application Architecture & File Structure](#4-application-architecture--file-structure)
5. [Setup & Installation Instructions](#5-setup--installation-instructions)
6. [Instructions to Run & Deploy (Local & Vercel)](#6-instructions-to-run--deploy-local--vercel)
7. [Screenshots & Demonstration](#7-screenshots--demonstration)
8. [AI Development Experience — How I Used Code0](#8-ai-development-experience--how-i-used-code0)
9. [5 Specific Code0 Usage Examples](#9-5-specific-code0-usage-examples)
10. [Assessment Checklist & Engineering Documentation](#10-assessment-checklist--engineering-documentation)

---

## 1. Project Name & Description

**Real-World Problem:** Small engineering teams, startups, and developers often do not realize their websites or REST APIs have gone down until end users report an outage.

**Solution:** **PulseBoard** is a pure **MERN stack** web application (`MongoDB` + `Express.js` + `React.js` + `Node.js`) that lets authenticated users register HTTP/HTTPS endpoints to monitor, probes them on a configurable schedule or on demand, persists HTTP status codes and response-time latency in MongoDB, automatically opens an active incident when consecutive failures reach a threshold, auto-resolves the incident on recovery, and visualizes live service health and latency metrics on a responsive React dashboard.

### Core User Workflows

1. **Register / Sign In:** Create an account or log in with JWT authentication (starts cleanly with zero pre-seeded dummy data).
2. **Create & Manage Monitors:** Add any HTTP/HTTPS endpoint (`GET` or `HEAD`, interval `1` / `5` / `10` / `30` min, expected status code, timeout, tags), edit, pause/resume, delete (with cascade cleanup), or run an immediate **"Check now"** probe.
3. **Monitor Live Dashboard:** View total, `Up`, `Down`, and `Paused` monitors, active incident banners, and 24-hour uptime & average latency (polled live every 30s).
4. **Inspect Telemetry & Latency Charts:** Open any monitor to view `24h` / `7d` / `30d` Recharts latency line graphs, `uptime %`, average & `p95` latency, and paginated check history.
5. **Track & Resolve Incidents:** Filter incidents (`open`, `acknowledged`, `resolved`), acknowledge active outages, post timestamped investigation notes, or resolve manually while automated checks handle recovery.

---

## 2. Features & Functionality (Mandatory Core vs. Optional Enhancements)

Mandatory assessment requirements are clearly separated below from optional enhancements:

### A. Mandatory Core MERN Features

- **JWT Authentication & Per-User Isolation (Node.js + Express.js + MongoDB):** Register, login, and session restore (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`) with `bcryptjs` password hashing (`select: false` in Mongoose). Every query scopes strictly by `{ owner: req.user.id }` (`404` returned for foreign IDs).
- **Monitors CRUD & Immediate Probing:** Full REST CRUD (`/api/monitors`), regex-escaped search, status filter, sorting, pagination, pause/resume, cascade deletion of associated `Check` and `Incident` documents, and manual **"Check now"** execution.
- **Automated Health Checker & Background Scheduler (Node.js):** `node-cron` ticks every minute in stateful Node servers, selects due active monitors, bounds concurrency with `p-limit(10)`, prevents overlapping ticks, classifies failures (`Timeout`, `DNS lookup failed`, `Connection refused`, `Wrong status code`, `TLS error`), and blocks SSRF targets (`ssrfGuard.js`).
- **Automated Incident State Machine & MongoDB Persistence:** Opens an incident after `FAILURE_THRESHOLD` consecutive failures (default `3`), prevents duplicate active incidents via a MongoDB **partial unique index** (`unique_active_incident_per_monitor`), auto-resolves on recovery, and expires old checks automatically via a MongoDB **TTL index** (`RETENTION_DAYS`, default `30`).
- **End-to-End Validation & Error Handling:** Reusable Zod `validate()` middleware on all request bodies, queries, and ObjectId params; fail-fast startup environment validation (`env.js`); 8-branch central Express `errorHandler.js`; React Hook Form + Zod client validation; Axios `401` auto-logout interceptor; React `ErrorBoundary`; and explicit loading/empty/error states on every view.
- **Responsive React Frontend:** Custom vector SVG brand logo, collapsible left telemetry sidebar with custom icons, live `/api/health` operational badge, summary stat cards, Recharts latency charts, confirmation modals, and toast notifications.

### B. Optional Enhancements (Built After Core MERN Requirements Were Verified)

- **Full-Stack Vercel Deployment (`vercel.json` + `api/index.js`):** Hosts both the Vite React SPA (`client/dist`) and Express REST API (`/api/*` Serverless Function) on a single Vercel project backed by **MongoDB Atlas**.
- **Light & Dark Mode:** One-click theme switcher persisted in `localStorage` across all pages and charts.
- **CSV Telemetry Export:** Download historical check logs (`GET /api/monitors/:id/checks/export`) as RFC 4180 CSV with spreadsheet formula-injection escaping.
- **Public Read-Only Status Page:** Shareable `/status/:userId` page (`GET /api/status/:userId`) displaying sanitized service health and recent incidents without login.
- **Optional Webhook Alerts:** Fault-isolated Slack/Discord-compatible JSON webhook notifications (`ALERT_WEBHOOK_URL`) alongside structured Pino logs.

---

## 3. Technologies Used (MERN Stack)

| Layer                 | Technologies                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **M — MongoDB**       | **MongoDB 7 / MongoDB Atlas** + **Mongoose 8** (schemas, compound indexes, TTL retention index, partial unique active-incident index)                                          |
| **E — Express.js**    | **Express 4** REST API (`22` endpoints), `helmet`, `cors`, `express-rate-limit`, centralized error & Zod validation middleware                                                 |
| **R — React.js**      | **React 18** (Vite 5), React Router 6, Tailwind CSS, TanStack Query 5 (30s live polling), Axios (JWT & `401` interceptors), React Hook Form + Zod, Recharts, `react-hot-toast` |
| **N — Node.js**       | **Node.js 20+ LTS**, `jsonwebtoken`, `bcryptjs`, `axios` (outbound HTTP health checker), `node-cron`, `p-limit`, `pino` + `pino-http`, `dotenv`, `zod`                         |
| **Testing & Quality** | Jest, Supertest, `mongodb-memory-server` (backend); Vitest, React Testing Library, MSW (frontend); Playwright (E2E smoke test); ESLint v9, Prettier, Husky, `commitlint`       |

_(Every dependency is justified one-by-one in [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).)_

---

## 4. Application Architecture & File Structure

```mermaid
flowchart LR
  Browser["React.js SPA (client/)"] -->|"REST JSON / CSV + Bearer JWT"| API["Node.js + Express.js API (server/ & api/)"]
  PublicViewer["Public Status Page (/status/:userId)"] -->|"GET /api/status/:userId"| API
  API -->|"Mongoose 8"| Mongo[("MongoDB Atlas / MongoDB")]
  Cron["Node.js node-cron Scheduler (1m)"] -->|"p-limit(10)"| Checker["checkerService + ssrfGuard"]
  Checker -->|"HTTP GET/HEAD"| Targets["Monitored HTTP/HTTPS Endpoints"]
  Checker -->|"Save Check & Update Monitor"| Mongo
  Checker -->|"Threshold State Machine"| Incidents["incidentService"]
  Incidents -->|"Partial Unique Index"| Mongo
  Incidents -->|"Pino Log + Optional Webhook"| Alerts["alertService"]
```

**Backend Layering Rule:** `route -> controller (HTTP only) -> service (business logic only) -> model (Mongoose)`.
`server/src/app.js` builds the Express pipeline without `app.listen()` so Supertest tests it in-memory and `api/index.js` runs the exact same app on Vercel Serverless Functions, while `server/src/server.js` runs the stateful Node server with `node-cron` and graceful `SIGINT`/`SIGTERM` shutdown.

```text
pulseboard/
├── api/
│   └── index.js              # Vercel Serverless Function entry point (warm MongoDB caching)
├── client/                   # React.js (Vite + Tailwind CSS) frontend SPA
│   ├── public/favicon.svg    # Vector browser favicon
│   ├── src/
│   │   ├── api/              # Axios client (JWT + 401 interceptors) & REST modules
│   │   ├── components/       # ui/, layout/ (Sidebar), monitors/, incidents/
│   │   ├── config/           # env.js (defaults to /api in production builds, localhost:5000/api in dev)
│   │   ├── context/          # AuthContext & ThemeContext
│   │   ├── hooks/            # useAuth, useMonitors, useIncidents, useTheme
│   │   ├── pages/            # Dashboard, Monitors, MonitorDetail, MonitorForm, Incidents, PublicStatus, Auth
│   │   ├── routes/           # ProtectedRoute guard
│   │   ├── test/             # Vitest + React Testing Library + MSW suites (6 suites, 20 tests)
│   │   └── utils/            # Zod form schemas, formatters, storage, TanStack Query client
│   └── vite.config.js        # Vite bundler with vendor chunk splitting
├── server/                   # Node.js + Express.js backend & MongoDB integration
│   ├── src/
│   │   ├── config/           # env.js (fail-fast Zod config), db.js & localMongo.js
│   │   ├── controllers/      # Thin HTTP controllers (auth, monitor, incident, dashboard, status, health)
│   │   ├── jobs/             # scheduler.js (1-minute node-cron health check runner)
│   │   ├── middleware/       # auth, validate, errorHandler, notFound, rateLimiters
│   │   ├── models/           # User, Monitor, Check (TTL index), Incident (partial unique index)
│   │   ├── routes/           # Express REST routes (/api/health, /auth, /monitors, /incidents, /dashboard, /status)
│   │   ├── services/         # Pure domain logic (auth, monitor, checker, incident, alert, stats)
│   │   ├── utils/            # ApiError, asyncHandler, ssrfGuard, logger, response, constants
│   │   ├── validators/       # Zod request validation schemas
│   │   ├── app.js            # Express application factory
│   │   └── server.js         # Stateful server bootstrap & graceful shutdown
│   └── tests/                # Jest + Supertest unit & integration suites (8 suites, 71 tests)
├── e2e/smoke.spec.js         # Playwright Chromium E2E smoke test
├── scripts/                  # Cross-platform Node runners (setup.js, dev.js, e2e.js)
├── docs/                     # ARCHITECTURE.md, API.md, TESTING.md, DEPLOYMENT.md, assets/, screenshots/
├── vercel.json               # Full-stack Vercel build & rewrite configuration
└── package.json              # Root npm workspaces & quality scripts
```

---

## 5. Setup & Installation Instructions

### Prerequisites

- **Node.js** `>= 20 LTS` and **npm** `>= 10`
- **MongoDB**: **MongoDB Atlas** (`mongodb+srv://...`) or local MongoDB (`mongodb://127.0.0.1:27017/pulseboard`; includes an automatic local dev WiredTiger fallback in `.data/mongodb` if no local `mongod` service is running).

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/manishmotirale/frigga-project.git
cd frigga-project

# 2. Install root, server, and client dependencies & create server/.env and client/.env if missing
npm run setup
```

### Environment Variables

Configure `server/.env` (created from `server/.env.example`):

- `MONGODB_URI` — MongoDB Atlas URI (`mongodb+srv://<user>:<pass>@cluster.mongodb.net/pulseboard?retryWrites=true&w=majority`) or local URI
- `JWT_SECRET` — Secret key for signing JWTs (minimum 16 characters; 64-char random hex recommended)
- `ALLOW_PRIVATE_TARGETS` — `true` in local dev; **must be `false` in production / Vercel** (SSRF protection)
- `CORS_ORIGINS` — Allowed frontend origins (`http://localhost:5173,http://127.0.0.1:5173` locally; Vercel same-origin domains are allowed automatically)

Configure `client/.env` (optional on Vercel):

- `VITE_API_BASE_URL` — `http://localhost:5000/api` for local dev; automatically defaults to `/api` in production builds when unset.

---

## 6. Instructions to Run & Deploy (Local & Vercel)

### Run Locally

```bash
npm run dev
```

Starts the Express API on **http://localhost:5000** and the React Vite app on **http://localhost:5173**. Open `/register` to create your account and add your first monitor.

### Build & Deploy on Vercel

```bash
# Verify the exact Vercel production build locally
npm run vercel-build
```

To deploy live on **Vercel**:

1. Push `main` to GitHub and import the repository in [Vercel](https://vercel.com/new) with **Root Directory** left as `.` (`vercel.json` is auto-detected).
2. In **Project Settings -> Environment Variables**, import your local gitignored `atlas-credentials.env` (or set `MONGODB_URI`, `JWT_SECRET`, and `ALLOW_PRIVATE_TARGETS=false`) and ensure `0.0.0.0/0` is enabled in MongoDB Atlas **Network Access**.
3. Click **Deploy**. Full walkthrough: [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

### Automated Verification Commands

```bash
npm run format:check                       # Prettier formatting check
npm run lint                               # ESLint static analysis (0 errors, 0 warnings)
npm run test:coverage --workspace=server   # 8 suites, 71 Jest + Supertest + MongoDB tests (95.28% services coverage)
npm run test:client                        # 6 suites, 20 Vitest + React Testing Library + MSW tests
npm run vercel-build                       # Production React SPA bundle in client/dist (0 warnings)
npm run test:e2e                           # Isolated Playwright Chromium E2E test (register -> monitor -> Check now)
```

---

## 7. Screenshots & Demonstration

### Sign-In Screen (Custom Vector Brand Logo & Theme Switcher)

![PulseBoard Login](./docs/screenshots/login.png)

### Live System Overview Dashboard (Collapsible Telemetry Sidebar & Active Outage Banner)

![PulseBoard Dashboard](./docs/screenshots/dashboard.png)

### Monitor Detail, Recharts Latency Analytics & CSV Export

![PulseBoard Monitor Detail](./docs/screenshots/monitor-detail.png)

### Incident Tracking, Acknowledgement & Resolution

![PulseBoard Incidents](./docs/screenshots/incidents.png)

### Public Read-Only Status Page (Dark Mode)

![PulseBoard Public Status Dark Mode](./docs/screenshots/public-status-dark.png)

---

## 8. AI Development Experience — How I Used Code0

During development, I installed and used the **[Code0 VS Code Extension (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** as an interactive pair-programming assistant rather than a blind code generator:

- **Incremental phase-by-phase engineering:** Built the MERN stack step by step (workspace & fail-fast env config -> Express error pipeline & JWT auth -> Mongoose models, SSRF guard & HTTP checker -> incident state machine, scheduler & Vercel handler -> React dashboard & automated test suites) using Conventional Commits.
- **Full ownership & explainability:** Enforced strict `route -> controller -> service -> model` layering on the backend, standard React hooks and accessible forms on the frontend, and zero opaque abstractions so every module is straightforward to explain and maintain.
- **Independent verification & real debugging:** Verified every API response, MongoDB index, and UI workflow with `92` automated tests (`Jest`, `Supertest`, `mongodb-memory-server`, `Vitest`, `MSW`, `Playwright`) and live MongoDB Atlas checks, documenting **7 real bugs caught and fixed** (`BUG-001`–`BUG-007`) and **7 honest known limitations** in [docs/TESTING.md](./docs/TESTING.md).

---

## 9. 5 Specific Code0 Usage Examples

### Activity 1: Monorepo Workspace, Quality Gates & Fail-Fast Zod Environment Validation

- **How Code0 Helped:** Scaffolded npm workspaces (`server`, `client`), ESLint v9 Flat Config, Prettier, Husky + `commitlint`, Node process scripts (`scripts/setup.js`, `scripts/dev.js` without `concurrently`/`nodemon`), and `server/src/config/env.js` using a custom `booleanString()` Zod parser so `"false"` never coerces to `true` via `Boolean("false")`.
- **What I Independently Verified:** Ran `npm run setup`, `npm run lint`, `npm run format:check`, and negative `parseEnv()` cases confirming missing `JWT_SECRET` or invalid URLs fail fast at startup and `ALLOW_PRIVATE_TARGETS=false` parses strictly as boolean `false`.
- **Final Outcome:** Clean, reproducible MERN workspace with strict static analysis and fail-fast configuration safety.

### Activity 2: Express Error Pipeline, Reusable Zod Validation & JWT Authentication

- **How Code0 Helped:** Structured the 8-branch `errorHandler.js` (`ApiError`, malformed JSON, `ZodError`, Mongoose `ValidationError`/`CastError`, MongoDB `E11000`, JWT errors, sanitized `500`), reusable `validate()` middleware, Pino credential redaction, `app.js`/`server.js` split, and `bcryptjs` auth (`select: false` + timing-safe dummy hash compare).
- **What I Independently Verified:** Tested `200/201/400/401/404/409/422/429` responses in `auth.test.js` with Supertest and queried MongoDB directly to confirm passwords are stored as `$2a$10$...` hashes and omitted from JSON responses.
- **Final Outcome:** Predictable REST envelopes, thin HTTP controllers, and secure stateless JWT authentication.

### Activity 3: SSRF-Protected Health Checker, Monitors CRUD & Batched MongoDB Aggregations

- **How Code0 Helped:** Implemented defense-in-depth `ssrfGuard.js` (blocking non-HTTP(S), credentials, `localhost`, RFC 1918 private IPs, `169.254.169.254` metadata, IPv6 loopback/private literals, private DNS resolutions, and unsafe redirect hops), `checkerService.js`, batched `$match` + `$group` 24h uptime queries (`computeUptimeMapForMonitors`), CSV export, and sanitized `/api/status/:userId`.
- **What I Independently Verified:** Tested SSRF blocking across IPv4/IPv6/DNS mocks (catching and fixing **BUG-002** on bracketed IPv6 whitespace), `404` per-owner tenant isolation across all monitor endpoints, cascade delete of `Check` and `Incident` records, and nearest-rank `p95` latency math.
- **Final Outcome:** Fast, SSRF-hardened endpoint probing and latency analytics with zero N+1 MongoDB queries.

### Activity 4: Incident State Machine, Partial Unique Index, Cron Scheduler & Vercel Serverless Entry

- **How Code0 Helped:** Designed the MongoDB partial unique index on active incidents (`status: { $in: ['open', 'acknowledged'] }`) with `E11000` race handling, dynamic `collMod` TTL retention sync on `Check`, `node-cron` + `p-limit(10)` scheduler (`scheduler.js`), and warm-cached Vercel Serverless routing (`api/index.js` + `vercel.json`).
- **What I Independently Verified:** Verified 0 incidents at 2 failures, 1 `open` incident on the 3rd failure, counter update on the 4th failure, DB-level `E11000` rejection on concurrent active inserts, automatic recovery resolution, live MongoDB Atlas `/api/health` (`200 OK`), and fixed **BUG-001** (Mongoose 8 populated `toJSON`).
- **Final Outcome:** Race-safe automated incident lifecycle compatible with both stateful Node servers and Vercel Serverless deployments.

### Activity 5: React Dashboard UI, Automated Test Suites & Cross-Platform Debugging

- **How Code0 Helped:** Built the React 18 SPA (`BrandLogo`, collapsible `Sidebar`, `ThemeContext` dark mode, decoupled Axios `401` auto-logout event subscription, React Hook Form + Zod forms, Recharts latency charts), 8 Jest suites (`71` tests), 6 Vitest + MSW suites (`20` tests), and Playwright E2E smoke testing (`e2e/smoke.spec.js`).
- **What I Independently Verified:** Verified `95.28%` `services/` statement coverage, `20/20` Vitest tests, `0`-warning vendor-split `npm run vercel-build`, `1/1` Playwright Chromium E2E test, and diagnosed/fixed **BUG-003** through **BUG-007**.
- **Final Outcome:** Responsive, user-friendly MERN application backed by `92` automated tests.

---

## 10. Assessment Checklist & Engineering Documentation

- [x] **1. Application Development:** MongoDB + Express.js + React.js + Node.js, practical uptime/incident problem, core workflows, input validation, error handling, responsive UI
- [x] **2. Code Quality:** Layered `route -> controller -> service -> model` architecture, ESLint + Prettier (`0` errors/warnings), no `console.log` in backend/serverless code, no committed secrets
- [x] **3. Testing & Debugging:** `71` backend Jest/Supertest/MongoDB tests + `20` frontend Vitest/MSW tests + `1` Playwright E2E test (`92` total), 7 real bugs documented, 7 known limitations documented
- [x] **4. Mandatory AI Tool (Code0):** Used `frigga.code0` during development and documented 5 specific activities with independent verification and outcomes
- [x] **5. Public GitHub Repository & Complete README:** Public repo with all 9 required README sections, architecture diagram, setup/run/Vercel instructions, and live screenshots

### Engineering Docs

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture, layering rules, and per-package dependency justification
- [docs/API.md](./docs/API.md) — REST API reference (`22` endpoints, request/response envelopes, error codes)
- [docs/TESTING.md](./docs/TESTING.md) — Automated coverage report, workflow matrix, real bugs fixed (`BUG-001`–`BUG-007`), and known limitations
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Step-by-step full-stack Vercel + MongoDB Atlas deployment guide

## License

[MIT](./LICENSE)
