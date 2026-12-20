<p align="left">
  <img src="./docs/assets/logo.svg" alt="PulseBoard — MERN Stack Uptime & Incident Tracker" width="360" />
</p>

# PulseBoard — Uptime & Incident Tracker (MERN Stack)

[![CI](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml/badge.svg)](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](https://nodejs.org/)
[![Deploy Ready: Vercel](https://img.shields.io/badge/Vercel-Ready-000000.svg?logo=vercel)](./docs/DEPLOYMENT.md)

A full-stack **MERN** (**MongoDB, Express.js, React.js, Node.js**) uptime monitoring and automated incident-tracking web application built for the **Frigga Cloud — Software Developer Intern** technical assessment.

- **Public GitHub Repository:** https://github.com/manishmotirale/frigga-project
- **AI Pair-Programming Tool Used:** [Code0 VS Code Extension (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)

---

## Table of Contents

1. [Project Name & Description](#1-project-name--description)
2. [Features & Functionality (Mandatory Core vs. Optional Enhancements)](#2-features--functionality-mandatory-core-vs-optional-enhancements)
3. [Technologies Used (MERN Stack)](#3-technologies-used-mern-stack)
4. [Application Architecture](#4-application-architecture)
5. [Setup & Installation Instructions](#5-setup--installation-instructions)
6. [Instructions to Run & Deploy (Local & Vercel)](#6-instructions-to-run--deploy-local--vercel)
7. [Screenshots & Demonstration](#7-screenshots--demonstration)
8. [AI Development Experience — How I Used Code0](#8-ai-development-experience--how-i-used-code0)
9. [5 Specific Code0 Usage Examples](#9-5-specific-code0-usage-examples)
10. [Assessment Checklist & Additional Documentation](#10-assessment-checklist--additional-documentation)

---

## 1. Project Name & Description

**Real-World Problem:** Small engineering teams, startups, and indie developers often do not realize their websites or REST APIs have gone down until end users complain.

**Solution:** **PulseBoard** is a pure **MERN stack** web application (`MongoDB` + `Express.js` + `React.js` + `Node.js`) that lets authenticated users register HTTP/HTTPS endpoints to monitor, probes them on a configurable schedule or on demand, persists check status codes and response-time latency in MongoDB, automatically opens an active incident after consecutive failures cross a threshold, auto-resolves the incident on recovery, and displays live service health and latency analytics on an intuitive React dashboard.

### Core User Workflows

1. **Register / Sign In:** Create an account or log in with JWT authentication (starts cleanly with zero pre-seeded dummy data).
2. **Create & Manage Monitors:** Add any HTTP/HTTPS endpoint (`GET` or `HEAD`, interval `1` / `5` / `10` / `30` min, expected status code, timeout, tags), edit, pause/resume, delete (with cascade cleanup), or trigger an on-demand **"Check now"** probe.
3. **Monitor Live Dashboard:** View total, `Up`, `Down`, and `Paused` monitors, active incident alerts, and 24-hour uptime & average latency (auto-refreshed every 30s).
4. **Inspect Telemetry & Latency Charts:** Open any monitor to explore `24h` / `7d` / `30d` Recharts latency line graphs, `uptime %`, average & `p95` latency, and paginated check history.
5. **Track & Resolve Incidents:** Filter incidents (`open`, `acknowledged`, `resolved`), acknowledge active outages, post timestamped investigation notes, or resolve manually while automated checks handle recovery.

---

## 2. Features & Functionality (Mandatory Core vs. Optional Enhancements)

To keep the scope clear and transparent, **mandatory MERN assessment requirements** are separated below from **optional enhancements**:

### A. Mandatory Core MERN Features

- **JWT Authentication & Per-User Isolation (Node.js + Express.js + MongoDB):** Register, log in, and session restore (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`) with `bcryptjs` password hashing (`select: false` in Mongoose). Every query scopes strictly by `{ owner: req.user.id }` (`404` returned for foreign IDs).
- **Monitors CRUD & Immediate Probing:** Full REST CRUD (`/api/monitors`), regex-escaped search, status filter, sorting, pagination, pause/resume, cascade deletion of associated `Check` and `Incident` documents, and manual **"Check now"** execution.
- **Automated Health Checker & Background Scheduler (Node.js):** `node-cron` ticks every minute in stateful Node servers, selects due active monitors, bounds concurrency with `p-limit(10)`, prevents overlapping ticks, classifies failures (`Timeout`, `DNS lookup failed`, `Connection refused`, `Wrong status code`, `TLS error`), and guards against SSRF (`ssrfGuard.js`).
- **Automated Incident State Machine & MongoDB Persistence:** Opens an incident after `FAILURE_THRESHOLD` consecutive failures (default `3`), enforces zero duplicate active incidents via a MongoDB **partial unique index** (`unique_active_incident_per_monitor`), auto-resolves on recovery, and expires old checks automatically via a MongoDB **TTL index** (`RETENTION_DAYS`, default `30`).
- **End-to-End Validation & Error Handling:** Reusable Zod `validate()` middleware on all request bodies, queries, and ObjectId params; fail-fast startup environment validation (`env.js`); 8-branch central Express `errorHandler.js`; React Hook Form + Zod client validation; Axios `401` auto-logout interceptor; React `ErrorBoundary`; and explicit loading/empty/error states on every view.
- **Responsive React Frontend:** Clean, accessible UI with a custom SVG brand logo, collapsible left telemetry sidebar, custom vector icons, live `/api/health` indicator, summary stat cards, Recharts latency charts, confirmation modals, and toast feedback.

### B. Optional Enhancements (Built After Core MERN Requirements Were Verified)

- **Full-Stack Vercel Deployment Support (`vercel.json` + `api/index.js`):** Deploy both the Vite React SPA and Express REST API together on Vercel with MongoDB Atlas connection caching and automatic same-origin `*.vercel.app` CORS handling.
- **Light & Dark Mode:** One-click theme switcher persisted in `localStorage` across all pages and charts.
- **CSV Telemetry Export:** Download historical check logs (`GET /api/monitors/:id/checks/export`) as RFC 4180 CSV with spreadsheet formula-injection escaping.
- **Public Read-Only Status Page:** Shareable `/status/:userId` status page (`GET /api/status/:userId`) displaying sanitized service health and recent incidents without login.
- **Optional Webhook Alerts:** Fault-isolated Slack/Discord-compatible JSON webhook notifications (`ALERT_WEBHOOK_URL`) alongside structured Pino logs.
- **Zero-Friction Local Dev MongoDB Fallback:** Connects to **MongoDB Atlas** or local **MongoDB (`mongod`)** via `MONGODB_URI`; in local `development` mode only, if no `mongod` service is running on `127.0.0.1:27017`, automatically boots an embedded persistent WiredTiger MongoDB instance in `.data/mongodb` so `npm run dev` works immediately on any machine.

---

## 3. Technologies Used (MERN Stack)

| Layer                 | Technologies                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **M — MongoDB**       | **MongoDB 7** (MongoDB Atlas or local MongoDB Community Server) + **Mongoose 8** (schemas, compound indexes, TTL retention index, partial unique active-incident index)        |
| **E — Express.js**    | **Express 4** REST API, `helmet`, `cors`, `express-rate-limit`, centralized error & Zod validation middleware                                                                  |
| **R — React.js**      | **React 18** (Vite 5), React Router 6, Tailwind CSS, TanStack Query 5 (30s live polling), Axios (JWT & `401` interceptors), React Hook Form + Zod, Recharts, `react-hot-toast` |
| **N — Node.js**       | **Node.js 20+ LTS**, `jsonwebtoken`, `bcryptjs`, `axios` (outbound HTTP health checker), `node-cron`, `p-limit`, `pino` + `pino-http`, `dotenv`, `zod`                         |
| **Testing & Quality** | Jest, Supertest, `mongodb-memory-server` (backend); Vitest, React Testing Library, MSW (frontend); Playwright (E2E smoke test); ESLint v9, Prettier, Husky, `commitlint`       |

_(Every single dependency is explained in one line in [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md#3-dependency-justification-every-library-explained).)_

---

## 4. Application Architecture

```mermaid
flowchart LR
  Browser["React.js SPA (client/)"] -->|"REST JSON / CSV + Bearer JWT"| API["Node.js + Express.js API (server/ & api/)"]
  PublicViewer["Public Status Page (/status/:userId)"] -->|"GET /api/status/:userId"| API
  API -->|"Mongoose 8"| Mongo[("MongoDB")]
  Cron["Node.js node-cron Scheduler (1m)"] -->|"p-limit(10)"| Checker["checkerService + ssrfGuard"]
  Checker -->|"HTTP GET/HEAD"| Targets["Monitored HTTP/HTTPS Endpoints"]
  Checker -->|"Save Check & Update Monitor"| Mongo
  Checker -->|"Threshold State Machine"| Incidents["incidentService"]
  Incidents -->|"Partial Unique Index"| Mongo
  Incidents -->|"Pino Log + Optional Webhook"| Alerts["alertService"]
```

**Backend Layering Rule:** `route -> controller (HTTP only) -> service (business logic only) -> model (Mongoose)`.
No business logic lives in controllers; no Express `req`/`res` objects enter services. `server/src/app.js` builds the Express pipeline without `app.listen()` so Supertest runs cleanly in-memory during tests and `api/index.js` mounts the exact same app on Vercel Serverless Functions, while `server/src/server.js` manages stateful MongoDB startup, index synchronization, cron ticks, and graceful `SIGINT`/`SIGTERM` shutdown.

```text
pulseboard/
├── api/
│   └── index.js              # Vercel Serverless Function entry point (warm MongoDB caching)
├── client/                   # React.js (Vite + Tailwind CSS) frontend SPA
│   ├── public/               # favicon.svg
│   ├── vercel.json           # Optional split-frontend Vercel SPA rewrite config
│   └── src/
│       ├── api/              # Axios instance (JWT + 401 interceptors) & API modules
│       ├── components/       # ui/ (BrandLogo, StatCard, StatusBadge, ...), layout/ (Sidebar), monitors/, incidents/
│       ├── context/          # AuthContext & ThemeContext
│       ├── hooks/ pages/ routes/ utils/ test/
├── server/                   # Node.js + Express.js backend & MongoDB integration
│   ├── src/
│   │   ├── config/           # env.js (fail-fast Zod validation) & db.js (Mongoose connection)
│   │   ├── models/           # User, Monitor, Check (TTL index), Incident (partial unique index)
│   │   ├── routes/           # Express route definitions (/api/auth, /monitors, /incidents, /dashboard, /status)
│   │   ├── controllers/      # Thin HTTP request/response handlers
│   │   ├── services/         # Pure domain logic (auth, monitor, checker, incident, alert, stats)
│   │   ├── jobs/             # scheduler.js (1-minute node-cron health check runner)
│   │   ├── middleware/       # auth, validate, errorHandler, notFound, rateLimiters
│   │   ├── validators/       # Zod request schemas
│   │   ├── utils/            # ApiError, asyncHandler, ssrfGuard, logger, response, constants
│   │   ├── app.js            # Express app factory
│   │   └── server.js         # Stateful server bootstrap & graceful shutdown
│   └── tests/                # unit/ & integration/ (Jest + Supertest + mongodb-memory-server)
├── e2e/                      # Playwright end-to-end browser smoke test
├── scripts/                  # Cross-platform Node setup, dev, and e2e runners
├── docs/                     # Architecture, API, Testing, Bugs Fixed, Known Limitations, Code0 Usage, Viva, Deployment
├── vercel.json               # Full-stack Vercel deployment configuration (SPA + /api/* Serverless)
└── requests.http             # Runnable VS Code REST Client file (22 endpoints)
```

> **SSRF Security Note:** Because PulseBoard probes user-supplied URLs, `ssrfGuard.js` permits only `http:`/`https:`, blocks embedded credentials, and when `ALLOW_PRIVATE_TARGETS=false` (mandatory in production / Vercel) blocks `localhost`, private RFC 1918 IPs, cloud metadata (`169.254.169.254`), IPv6 loopback/private addresses, private DNS resolutions, and unsafe redirect hops.

---

## 5. Setup & Installation Instructions

### Prerequisites

- **Node.js** `>= 20 LTS` and **npm** `>= 10`
- **MongoDB**:
  - **MongoDB Atlas** free M0 cluster URI, **or**
  - Local **MongoDB Community Server** (`mongodb://127.0.0.1:27017/pulseboard`), **or**
  - Built-in local dev fallback (if no local `mongod` service is running on `127.0.0.1:27017` during development, PulseBoard automatically starts a persistent local WiredTiger MongoDB instance in `.data/mongodb`).

### Step-by-Step Installation

```bash
# 1. Clone the repository
git clone https://github.com/manishmotirale/frigga-project.git
cd frigga-project

# 2. Install root, server, and client dependencies & create server/.env and client/.env from .env.example
npm run setup
```

### Environment Configuration

Review `server/.env` (created automatically by `npm run setup`):

- `MONGODB_URI` — Your MongoDB Atlas connection string or local `mongodb://127.0.0.1:27017/pulseboard`
- `JWT_SECRET` — Secret key for signing JWT tokens (minimum 16 chars; use 32+ random hex chars in production)
- `PORT` — Express API port (default `5000`)
- `CORS_ORIGINS` — Allowed React frontend origin(s) (default `http://localhost:5173,http://127.0.0.1:5173`)

Review `client/.env`:

- `VITE_API_BASE_URL` — Express API base URL (`http://localhost:5000/api` locally; defaults automatically to `/api` in production Vercel builds when unset)

---

## 6. Instructions to Run & Deploy (Local & Vercel)

### Run Locally

```bash
# Start the Node/Express API (:5000) and React Vite frontend (:5173) concurrently
npm run dev
```

Open **http://localhost:5173** in your browser, register an account on `/register`, and add your first HTTP/HTTPS monitor (e.g. `https://example.com`).

### Deploy on Vercel (Full-Stack MERN + MongoDB Atlas)

1. Import this repository in [Vercel](https://vercel.com/new) with **Root Directory** left at `.` (`vercel.json` is auto-detected).
2. Add three Environment Variables in Vercel Project Settings:
   - `MONGODB_URI` = your **MongoDB Atlas** connection string (`0.0.0.0/0` network access enabled in Atlas)
   - `JWT_SECRET` = a 32+ character random hex secret
   - `ALLOW_PRIVATE_TARGETS` = `false`
3. Click **Deploy**. Vercel builds `client/dist`, mounts `/api/*` via `api/index.js`, and serves SPA deep links automatically. See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for full details.

### Running Automated Tests, Linting & Production Build

```bash
npm run format:check                       # Prettier formatting check
npm run lint                               # ESLint static analysis (0 errors, 0 warnings)
npm run test:coverage --workspace=server   # 8 suites, 71 Jest + Supertest + MongoDB tests (95.28% services coverage)
npm run test:client                        # 6 suites, 20 Vitest + React Testing Library + MSW tests
npm run build                              # Production React bundle in client/dist (0 warnings)
npm run test:e2e                           # Playwright Chromium E2E smoke test (register -> create monitor -> check now)
```

---

## 7. Screenshots & Demonstration

### Sign-In Screen (Custom Vector Brand Logo & Theme Switcher)

![PulseBoard Login](./docs/screenshots/login.png)

### Live System Overview Dashboard (Collapsible Sidebar, Summary Metrics & Active Outage Banner)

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

- **Incremental phase-by-phase engineering:** Built the MERN stack step by step (monorepo & env validation -> Express error pipeline & JWT auth -> Mongoose models, SSRF guard & health checker -> incident state machine & scheduler -> React UI -> automated tests & debugging) on dedicated Git branches with Conventional Commits.
- **Full ownership & explainability:** Kept the architecture clean and standard (`route -> controller -> service -> model`), justified every npm library in [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md), and avoided opaque abstractions so I can explain and modify every file independently.
- **Independent verification after every change:** Verified every API endpoint, MongoDB index, React state transition, and edge case through automated tests (`Jest`, `Supertest`, `mongodb-memory-server`, `Vitest`, `MSW`, `Playwright`) and live browser/API runs, logging **only real bugs** encountered and fixed in [`docs/BUGS_FIXED.md`](./docs/BUGS_FIXED.md) (`BUG-001`–`BUG-007`).

---

## 9. 5 Specific Code0 Usage Examples

| #   | Development Activity                                  | How Code0 Helped                                                                                                                                      | What I Independently Verified                                                                                                              | Final Outcome                                                        |
| --- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 1   | **Monorepo Tooling & Fail-Fast Zod Env Validation**   | Scaffolded npm workspaces (`server`, `client`), ESLint v9, Prettier, Husky, and `server/src/config/env.js` with a safe `booleanString()` Zod parser.  | Tested `npm run setup`, `lint`, `commitlint`, and negative `parseEnv()` cases confirming `"false"` parses to `false` (unlike `Boolean()`). | Reproducible MERN workspace that fails fast on invalid `.env` files. |
| 2   | **Express Error Pipeline, Zod Middleware & JWT Auth** | Structured the 8-branch `errorHandler.js`, reusable `validate()` middleware, Pino secret redaction, `app.js`/`server.js` split, and `bcryptjs` login. | Verified `200/201/400/401/404/409/422/429` envelopes with Supertest and confirmed `passwordHash` is hashed in MongoDB and omitted in JSON. | Uniform REST responses, timing-safe auth, and thin controllers.      |
| 3   | **SSRF-Safe Health Checker & MongoDB Aggregations**   | Implemented `ssrfGuard.js` (IPv4/IPv6/metadata/DNS/redirect checks), `checkerService.js`, batched `$group` 24h uptime queries, and CSV/status APIs.   | Tested blocking of `169.254.169.254`, `[::1]`, private DNS mocks, `404` tenant isolation, cascade delete, CSV escaping, and `p95` math.    | Secure URL probing with zero N+1 MongoDB dashboard queries.          |
| 4   | **Incident State Machine, Indexes & Cron Scheduler**  | Designed the MongoDB partial unique index for active incidents, `collMod` TTL retention sync, `node-cron` + `p-limit(10)` scheduler, and `api/index`. | Verified threshold open (`3` fails), `E11000` race protection, auto-resolve on recovery, Vercel handler routing, and fixed **BUG-001**.    | Duplicate-free automated incident lifecycle and Vercel API entry.    |
| 5   | **React Dashboard UI, Automated Testing & Debugging** | Built the React SPA (collapsible sidebar, Recharts charts, RHF+Zod forms, Axios `401` logout), 8 Jest suites (71 tests), and 6 Vitest suites (20).    | Verified `95.28%` `services/` coverage, `20/20` Vitest tests, `1/1` Playwright E2E smoke test, and fixed **BUG-002** through **BUG-007**.  | Responsive, accessible MERN app backed by 92 automated tests.        |

For full per-activity engineering notes, see [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md).

---

## 10. Assessment Checklist & Additional Documentation

- [x] **1. Application Development:** MongoDB + Express.js + React.js + Node.js, practical uptime/incident problem, core workflows, input validation, error handling, user-friendly UI
- [x] **2. Code Quality:** Layered `route -> controller -> service -> model` architecture, ESLint + Prettier (`0` errors/warnings), no `console.log`, no committed secrets
- [x] **3. Testing & Debugging:** `71` backend Jest/Supertest/MongoDB tests + `20` frontend Vitest/MSW tests + `1` Playwright E2E smoke test, real bugs documented (`BUG-001`–`BUG-007`), known limitations documented
- [x] **4. Mandatory AI Tool (Code0):** Used `frigga.code0` across development and documented 5 specific activities with independent verification and outcomes
- [x] **5. Public GitHub Repository & Complete README:** Public repo with all 9 required README sections, architecture diagram, setup/run/Vercel commands, and live screenshots

### Detailed Engineering Docs

- [docs/REQUIREMENTS_TRACEABILITY.md](./docs/REQUIREMENTS_TRACEABILITY.md) — Full Frigga Cloud assessment checklist mapped to source files & tests
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System design, layering rules, and per-library justification
- [docs/API.md](./docs/API.md) — REST API reference (`22` endpoints, request/response envelopes, error codes)
- [docs/TESTING.md](./docs/TESTING.md) — Automated coverage report & 21-scenario manual verification table
- [docs/BUGS_FIXED.md](./docs/BUGS_FIXED.md) — Real bugs identified and fixed during development (`BUG-001`–`BUG-007`)
- [docs/KNOWN_LIMITATIONS.md](./docs/KNOWN_LIMITATIONS.md) — Honest engineering limitations & production scaling plan
- [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) — Detailed 5-activity Code0 development & verification log
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Step-by-step Vercel + MongoDB Atlas deployment guide
- [docs/VIVA_NOTES.md](./docs/VIVA_NOTES.md) — Interview walkthrough notes to explain every component clearly
- [requests.http](./requests.http) — Runnable VS Code REST Client collection (`22` endpoints)

## License

[MIT](./LICENSE)
