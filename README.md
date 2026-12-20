<p align="left">
  <img src="./docs/assets/logo.svg" alt="PulseBoard — Cloud Uptime & Incident Tracker" width="360" />
</p>

# PulseBoard — Uptime & Incident Tracker

[![CI](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml/badge.svg)](https://github.com/manishmotirale/frigga-project/actions/workflows/ci.yml)
[![E2E & Screenshots](https://github.com/manishmotirale/frigga-project/actions/workflows/e2e-screenshots.yml/badge.svg)](https://github.com/manishmotirale/frigga-project/actions/workflows/e2e-screenshots.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](https://nodejs.org/)

A full-stack **MERN** (MongoDB, Express.js, React.js, Node.js) uptime monitoring and automated incident-tracking web application built for the **Frigga Cloud Labs — Software Developer Intern** technical assessment.

- **Repository:** https://github.com/manishmotirale/frigga-project

---

## Table of Contents

1. [Project Name & Description](#1-project-name--description)
2. [Features & Functionality](#2-features--functionality)
3. [Technologies Used](#3-technologies-used)
4. [Application Architecture](#4-application-architecture)
5. [Setup & Installation Instructions](#5-setup--installation-instructions)
6. [Instructions to Run the App](#6-instructions-to-run-the-app)
7. [Screenshots & Demo](#7-screenshots--demo)
8. [AI Development Experience — How I Used Code0](#8-ai-development-experience--how-i-used-code0)
9. [Specific Tasks Where I Used Code0](#9-specific-tasks-where-i-used-code0)
10. [Additional Documentation](#10-additional-documentation)

---

## 1. Project Name & Description

**PulseBoard** solves a practical problem for small engineering teams and indie developers: **not knowing when websites or APIs go down until users complain.**

PulseBoard lets authenticated users register HTTP/HTTPS endpoints to monitor, automatically probes them on a schedule, records status codes and response-time latency, automatically opens a single active incident after consecutive failures cross a configurable threshold, fires webhook + structured log alerts, auto-resolves incidents upon recovery, cleans up old check telemetry automatically, exposes shareable public status pages and CSV telemetry exports, and surfaces live status on a modern React dashboard with dark mode.

---

## 2. Features & Functionality

### User Features

- **Authentication & Tenant Isolation:** Register / log in with JWT bearer auth and `bcryptjs` hashing; every protected query scopes strictly to the logged-in owner (accessing another user's resource returns `404`, not `403`).
- **Collapsible Telemetry Sidebar & Custom Brand Identity:** Responsive left sidebar (collapsible to an icon rail on desktop, slide-over drawer on mobile) featuring custom vector icons, live monitor & active-incident count badges, a quick `+ Add Monitor` launcher, and a live **API & DB Operational** status widget polling `/api/health`.
- **Light & Dark Mode:** Instant one-click theme switcher persisted in `localStorage` across the dashboard, charts, forms, auth screens, and public status pages.
- **Monitors CRUD & Actions:** Create, edit, delete (cascade-deletes checks and incidents), pause/resume, search (regex-escaped), filter by status, sort, paginate, and trigger on-demand **"Check now"** probes.
- **Live Dashboard:** Counts of `Up`, `Down`, `Paused`, open/acknowledged incidents, overall 24h uptime & average latency, active incident banner, and 30-second live polling via TanStack Query.
- **Monitor Detail, Telemetry & CSV Export:** Interactive Recharts response-time line chart across `24h` / `7d` / `30d` windows, `uptime %`, average & nearest-rank `p95` latency cards, one-click **Export CSV** download (`GET /api/monitors/:id/checks/export` with RFC 4180 + formula-injection escaping), paginated recent checks table, and monitor-specific incident list.
- **Incident Management:** View all incidents filtered by status (`open`, `acknowledged`, `resolved`), acknowledge open incidents, add timestamped investigation notes, and resolve manually.
- **Public Read-Only Status Page:** Shareable `/status/:userId` page (`GET /api/status/:userId`) showing overall system health (`All Systems Operational` / `Partial System Outage` / `Major Service Disruption`), 24h uptime & latency metrics, sanitized component statuses, and active/recent incidents without requiring login.
- **Built-in Demo Endpoint:** `GET /api/demo/flaky?mode=up|down|slow|random` lets you demo and test outages without relying on external websites.

### Automation Features (In-App & DevOps)

- **Background Scheduler:** `node-cron` runs every minute, selects only due active monitors, bounds concurrency via `p-limit(10)`, prevents overlapping ticks, isolates per-monitor failures, and awaits in-flight ticks on graceful `SIGINT`/`SIGTERM` shutdown.
- **Incident State Machine:** Opens after `FAILURE_THRESHOLD` consecutive failures (default `3`), guaranteed duplicate-free by a MongoDB **partial unique index** (`unique_active_incident_per_monitor`), and auto-resolves on the first healthy check.
- **Fault-Isolated Alerts:** Writes structured Pino logs on every open/resolve event and sends Slack/Discord-compatible JSON webhooks when `ALERT_WEBHOOK_URL` is configured (webhook failures never crash the scheduler).
- **Automatic Data Retention:** MongoDB TTL index on `Check.checkedAt` (`RETENTION_DAYS`, default `30`), synced dynamically at boot via `collMod`.
- **Zero-Friction Embedded Dev Database Fallback:** In local `development` mode (never in production), if no external `mongod` or Docker container is listening on `127.0.0.1:27017`, the server and seed script automatically boot a persistent WiredTiger MongoDB instance inside gitignored `.data/mongodb` (with `fsync` shutdown flush and auto-seeding when empty) so `npm run dev` always works out of the box.
- **Database Seeding:** `npm run seed` idempotently creates a demo user (`demo@pulseboard.dev` / `DemoPassword123!`), 6 monitors, ~7 days of historical checks, 1 resolved incident, and 1 open incident.
- **CI/CD, Docker & E2E:** Multi-stage non-root Dockerfiles + `docker-compose.yml` (with healthchecks & Nginx reverse proxy), GitHub Actions (`ci.yml` + `e2e-screenshots.yml`), Dependabot, Husky + `lint-staged` + `commitlint`, and self-starting Playwright E2E smoke tests + screenshot automation.

---

## 3. Technologies Used

| Layer                     | Technologies                                                                                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**              | React 18, Vite 5, React Router 6, Tailwind CSS (`darkMode: 'class'`), TanStack Query 5, Axios (interceptors), React Hook Form + Zod, Recharts, `react-hot-toast`                                               |
| **Backend**               | Node.js 20+ (LTS), Express 4, Mongoose 8, Zod (API + env validation), `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `axios`, `node-cron`, `p-limit` (v3), `pino` + `pino-http`, `dotenv` |
| **Database**              | MongoDB 7 (local/Docker, MongoDB Atlas free tier, or automatic embedded persistent WiredTiger fallback in local dev) with compound, TTL retention, and partial unique indexes                                  |
| **Testing**               | Jest, Supertest, `mongodb-memory-server` (backend); Vitest, React Testing Library, MSW (frontend); Playwright (E2E + screenshots)                                                                              |
| **Code Quality & DevOps** | ESLint v9 (Flat Config), Prettier, Husky, `lint-staged`, `commitlint` (Conventional Commits), Docker (multi-stage non-root + Nginx), Docker Compose, GitHub Actions, Dependabot                                |

_(For a one-line justification of every single package, see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md#3-dependency-justification-every-library-explained).)_

---

## 4. Application Architecture

```mermaid
flowchart LR
  Browser["React 18 SPA + Dark Mode (client/)"] -->|"REST JSON / CSV + Bearer JWT"| API["Express 4 API (server/)"]
  PublicViewer["Public Status Viewer (/status/:userId)"] -->|"Read-Only GET /api/status/:userId"| API
  API -->|"Mongoose 8"| Mongo[("MongoDB 7")]
  Cron["node-cron Scheduler (1m tick)"] -->|"p-limit(10)"| Checker["checkerService + ssrfGuard"]
  Checker -->|"HTTP GET/HEAD"| Targets["Monitored Targets & /api/demo/flaky"]
  Checker -->|"Save Check & Update Monitor"| Mongo
  Checker -->|"Threshold State Machine"| Incidents["incidentService"]
  Incidents -->|"Partial Unique Index"| Mongo
  Incidents -->|"Webhook + Pino Log"| Alerts["alertService"]
```

**Backend Layering Rule:** `route -> controller (HTTP only) -> service (business logic only) -> model (Mongoose)`.
No business logic lives in controllers; no Express `req`/`res` objects enter services. `server/src/app.js` exports the Express app without listening so Supertest runs cleanly in-memory, while `server/src/server.js` handles DB startup, TTL sync, cron start, port binding, and graceful shutdown.

```text
pulseboard/
├── .github/                  # CI, E2E/screenshots workflows, Dependabot, PR template
├── .husky/                   # pre-commit (lint-staged) & commit-msg (commitlint)
├── client/                   # React 18 + Vite + Tailwind SPA + non-root Nginx Dockerfile
│   ├── public/               # favicon.svg & _redirects (Netlify / Cloudflare / Render SPA routing)
│   ├── vercel.json           # Zero-config Vercel SPA deep-link rewrite rules
│   └── src/
│       ├── api/              # Axios client (JWT + 401 interceptors), monitors, incidents, status
│       ├── components/       # ui/ (BrandLogo, ThemeToggle, ...), layout/ (Sidebar), monitors/, incidents/
│       ├── context/          # AuthContext & ThemeContext (dark mode persistence)
│       ├── hooks/ pages/ routes/ utils/ test/
├── server/                   # Express 4 API + scheduler + non-root Node Dockerfile
│   ├── src/
│   │   ├── config/           # env.js (fail-fast Zod), db.js + localMongo.js (dev fallback)
│   │   ├── models/           # User, Monitor, Check (TTL), Incident (partial unique)
│   │   ├── routes/ controllers/ validators/ middleware/ jobs/ utils/
│   │   ├── services/         # auth, monitor (+ CSV export), checker, incident, alert, stats (+ public status)
│   │   ├── app.js            # Express pipeline + optional SERVE_STATIC_CLIENT SPA hosting
│   │   └── server.js         # Bootstrap + graceful shutdown
│   ├── scripts/seed.js       # Idempotent demo dataset generator (supports SEED_BASE_API_URL)
│   └── tests/                # unit/ & integration/ (Jest + Supertest + in-memory Mongo)
├── e2e/                      # Playwright smoke test
├── scripts/                  # Cross-platform setup, dev, stackHelper, e2e, and screenshot runners
├── docs/                     # SVG logo, screenshots, Architecture, API, Testing, Bugs, Code0, Viva, Deployment
├── docker-compose.yml        # mongo + server + client with healthchecks
├── render.yaml               # One-click Render Blueprint for full-stack cloud deployment
└── requests.http             # VS Code REST Client collection (23 endpoints / 26 requests)
```

> **SSRF Security Note:** Because PulseBoard fetches user-supplied URLs, `ssrfGuard.js` allows only `http:`/`https:`, rejects embedded credentials, and when `ALLOW_PRIVATE_TARGETS=false` (mandatory in production) blocks `localhost`, private RFC 1918 ranges, link-local / cloud metadata (`169.254.169.254`), IPv6 loopback/private/IPv4-mapped addresses, private DNS resolutions, and unsafe redirect hops. Set `ALLOW_PRIVATE_TARGETS=true` **only** for local dev/demo against `/api/demo/flaky`.

---

## 5. Setup & Installation Instructions

### Prerequisites

- **Node.js** `>= 20 LTS` and **npm** `>= 10`
- **MongoDB** _(Optional for local dev! You can use Docker `mongo:7`, a local `mongod`, a free MongoDB Atlas cluster, or let PulseBoard automatically boot its built-in persistent local MongoDB fallback in `.data/mongodb`.)_

### Install & Configure

```bash
git clone https://github.com/manishmotirale/frigga-project.git
cd frigga-project

# Installs root, server, and client workspaces and copies .env.example -> .env if missing
npm run setup
```

Review `server/.env` if connecting to a custom MongoDB instance (`MONGODB_URI`, defaults to `mongodb://127.0.0.1:27017/pulseboard`) and ensure `JWT_SECRET` is at least 16 characters (32+ random hex in production).

---

## 6. Instructions to Run the App

### Option A — Instant Local Development (Works With or Without Docker / Local `mongod`)

```bash
# Optional: start external MongoDB via Docker (if omitted, PulseBoard auto-starts persistent embedded MongoDB in .data/mongodb)
# docker run -d --name pulseboard-mongo -p 27017:27017 mongo:7

# 1. Seed demo data (demo@pulseboard.dev / DemoPassword123!)
npm run seed

# 2. Start backend (:5000) and frontend (:5173) concurrently
npm run dev
```

Open **http://localhost:5173** and click **Use demo** on the login page (or register a new account).

### Option B — Full Stack with Docker Compose

```bash
npm run docker:up
docker compose exec server node scripts/seed.js
```

Open **http://localhost:8080** (Nginx serves the React SPA and proxies `/api/` to the backend container). Stop with `npm run docker:down`.

### Running Tests, Lint, Build & E2E

```bash
npm run format:check
npm run lint
npm run test:coverage --workspace=server   # 8 suites, 71 Jest + Supertest tests (95.28% services coverage)
npm run test:client                        # 6 suites, 20 Vitest + RTL + MSW tests
npm run build                              # Vendor-split production Vite build (0 warnings)
npm run test:e2e                           # Auto-starts dev stack if needed & runs Playwright smoke test
```

---

## 7. Screenshots & Demo

Screenshots are captured automatically from the live application into `docs/screenshots/` via Playwright (`npm run screenshots`):

```bash
npx playwright install chromium
npm run test:e2e
npm run screenshots
```

### Login Screen (Custom Vector Brand Identity & Theme Switcher)

![PulseBoard Login](./docs/screenshots/login.png)

### System Overview Dashboard (Collapsible Telemetry Sidebar & Live Health Badge)

![PulseBoard Dashboard](./docs/screenshots/dashboard.png)

### Monitor Detail, Latency Analytics & CSV Export

![PulseBoard Monitor Detail](./docs/screenshots/monitor-detail.png)

### Incident Tracking & Investigation

![PulseBoard Incidents](./docs/screenshots/incidents.png)

### Shareable Read-Only Public Status Page (Dark Mode)

![PulseBoard Public Status Dark Mode](./docs/screenshots/public-status-dark.png)

_(Demo account on login: `demo@pulseboard.dev` / `DemoPassword123!` — one-click **Use demo** button available on `/login`.)_

---

## 8. AI Development Experience — How I Used Code0

I used the **Code0 VS Code extension** as a structured pair-programmer rather than a black-box code generator:

- **Phase-by-phase workflow:** Built PulseBoard across small, reviewable phases on feature branches with Conventional Commits (`husky` + `lint-staged` + `commitlint`).
- **Strict explainability rule:** Every library required justification in `docs/ARCHITECTURE.md`, and every complex decision (SSRF guards, partial unique indexes, embedded dev MongoDB `fsync` persistence, Axios `401` decoupling, Mongoose serialization quirks) was reviewed so I can explain it independently in an interview.
- **Verification before committing:** After every phase I ran real checks (`mongodb-memory-server`, Supertest, Vitest, MSW, Playwright, ESLint, Prettier, Vite build) and logged **only real bugs** encountered during development in [`docs/BUGS_FIXED.md`](./docs/BUGS_FIXED.md) (`BUG-001` through `BUG-008`).

---

## 9. Specific Tasks Where I Used Code0

| #   | Task                                      | How Code0 Helped                                                                                                                                      | What I Independently Verified                                                                                                            | Outcome                                                           |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | **Monorepo & Zod Env Validation**         | Scaffolded npm workspaces, ESLint/Prettier/Husky/commitlint, and explicit `booleanString()` Zod parser (`env.js`).                                    | Verified `setup.js`, `lint`, `format:check`, `commitlint`, and negative `parseEnv()` tests (`"false"` -> `false`).                       | Fail-fast configuration & automated commit quality gates.         |
| 2   | **Error Pipeline & JWT Auth**             | Built 8-branch central `errorHandler.js`, Zod `validate()` middleware, Pino redaction, `app.js`/`server.js` split, and timing-safe login.             | Tested `200/201/400/401/404/409/422/429` responses + DB bcrypt hash persistence.                                                         | Uniform API envelopes and clean controller/service separation.    |
| 3   | **SSRF Guard, Checker & CSV/Status APIs** | Built IPv4/IPv6/cloud-metadata/DNS/redirect SSRF checks, batched `$group` uptime aggregation, formula-safe CSV export, and `/api/status/:userId`.     | Verified blocking of `169.254.169.254`, `[::1]`, private DNS mocks, CSV escaping (`'=CMD()`), public field sanitization, and `p95` math. | Defense-in-depth probing, telemetry export, and shareable status. |
| 4   | **Incident State Machine & Scheduler**    | Added MongoDB partial unique index, `collMod` TTL sync, fault-isolated Slack/Discord webhook alerts, and `node-cron` + `p-limit`.                     | Tested threshold open/auto-resolve, `E11000` race guard, webhook errors, and fixed **BUG-001**.                                          | Reliable background automation preventing duplicate incidents.    |
| 5   | **Sidebar UI, Dark Mode & Full Testing**  | Built custom SVG brand logo, collapsible telemetry sidebar, dark mode, 8 Jest suites (71 tests), 6 Vitest + MSW suites (20 tests), & embedded DB fix. | Achieved `95.28%` coverage on `services/`, `20/20` client tests, `1/1` Playwright E2E; fixed **BUG-002** through **BUG-008**.            | Zero-friction local startup and regression-tested full-stack app. |

See the full engineering log in [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md).

---

## 10. Additional Documentation

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System design, layering rule, and per-library justification
- [docs/API.md](./docs/API.md) — Complete REST endpoint matrix (`23` endpoints), envelopes, and error codes
- [docs/TESTING.md](./docs/TESTING.md) — Automated coverage report & 21-row manual testing checklist
- [docs/BUGS_FIXED.md](./docs/BUGS_FIXED.md) — Real bugs found and fixed during development (`BUG-001`–`BUG-008`)
- [docs/KNOWN_LIMITATIONS.md](./docs/KNOWN_LIMITATIONS.md) — Honest limitations & production scaling roadmap
- [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) — Detailed Code0 pair-programming log
- [docs/VIVA_NOTES.md](./docs/VIVA_NOTES.md) — Interview Q&A preparation guide
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Docker Compose VPS, Split Cloud (Atlas/Render/Vercel), & Single-Service `render.yaml` guides
- [docs/REQUIREMENTS_TRACEABILITY.md](./docs/REQUIREMENTS_TRACEABILITY.md) — Spec-to-code mapping matrix
- [requests.http](./requests.http) — Runnable VS Code REST Client collection (`23` endpoints / `26` requests)

## License

[MIT](./LICENSE)
