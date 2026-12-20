# AI Development Experience — Using Code0 in VS Code

This document records how the **[Code0 VS Code Extension (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** was used during the development of **PulseBoard**, how each AI-assisted task was independently verified, and the final engineering outcome across **5 specific MERN development activities**.

---

## How I Worked With Code0 (Methodology)

1. **Incremental, explainable phases:** Rather than generating an opaque codebase in a single prompt, I worked incrementally across focused feature branches (`chore/`, `feat/`, `test/`, `fix/`, `refactor/`) so every file stayed simple, readable, and easy to explain in an interview.
2. **Strict MERN architecture guardrails:** Enforced `route -> controller -> service -> model` separation on the Node.js/Express backend, Mongoose schema validation and database indexes on MongoDB, accessible React Hook Form + Zod forms on the React frontend, `no-console: "error"`, and zero committed secrets.
3. **Independent verification before every commit:** Every Code0-assisted module was verified with automated tests (`Jest`, `Supertest`, `mongodb-memory-server`, `Vitest`, `React Testing Library`, `MSW`, `Playwright`) and live browser/API execution. Real bugs caught during verification were documented in [`docs/BUGS_FIXED.md`](./BUGS_FIXED.md) (`BUG-001`–`BUG-007`).

---

## 5 Specific Development Activities Performed Using Code0

### Activity 1: Monorepo Architecture, Quality Gates & Fail-Fast Zod Environment Validation

- **What We Built:** npm workspaces monorepo (`server` + `client`), unified ESLint v9 Flat Config, Prettier, Husky + `lint-staged` + `commitlint`, cross-platform Node runner scripts (`scripts/setup.js`, `scripts/dev.js`), and fail-fast startup environment validation (`server/src/config/env.js`).
- **How Code0 Helped:**
  - Scaffolded workspace scripts using Node's built-in `child_process.spawn` and `node --watch-path=src` so we didn't need extra packages like `concurrently` or `nodemon`.
  - Helped design `server/src/config/env.js` with an explicit `booleanString()` Zod parser instead of `z.coerce.boolean()`, preventing the classic JavaScript pitfall where `Boolean("false") === true` (critical for `ALLOW_PRIVATE_TARGETS=false` in production).
- **What I Independently Verified:**
  - Ran `npm run setup` and confirmed `server/.env` and `client/.env` were created without overwriting existing files.
  - Tested `parseEnv()` directly with missing `JWT_SECRET`, invalid URLs, and `"false"` boolean strings to confirm fail-fast startup errors and accurate boolean parsing.
  - Verified `npm run lint`, `npm run format:check`, and `commitlint` rejection of non-conventional commit messages.
- **Final Outcome:** Clean, maintainable MERN project foundation where misconfigured environments fail immediately with clear messages and every commit passes automated lint and formatting checks.

---

### Activity 2: Express Error-Handling Pipeline, Reusable Zod Validation & JWT Authentication

- **What We Built:** Express 4 application pipeline (`server/src/app.js` + `server/src/server.js`), Pino structured logger with credential redaction, MongoDB connection lifecycle (`db.js`), reusable `validate()` middleware, 8-branch central `errorHandler.js`, rate limiters (`100/15m` general, `10/15m` auth), `User` Mongoose model, and JWT auth endpoints (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`).
- **How Code0 Helped:**
  - Consolidated `ApiError`, malformed JSON `SyntaxError`, `ZodError`, Mongoose `ValidationError`, `CastError`, MongoDB `E11000` duplicate-key errors, JWT errors, and unexpected `500` errors into one uniform JSON error envelope.
  - Separated `app.js` (no network port listen) from `server.js` (DB bootstrap, scheduler start, graceful `SIGINT`/`SIGTERM` shutdown) so Supertest can test all Express routes in-memory.
  - Implemented `select: false` on `passwordHash` and a precomputed dummy bcrypt hash check when an email isn't found during login to mitigate user-enumeration timing leaks.
- **What I Independently Verified:**
  - Tested every auth route and HTTP status code (`200`, `201`, `400`, `401`, `404`, `409`, `422`, `429`) via Supertest against `mongodb-memory-server`.
  - Queried MongoDB directly in `auth.test.js` to confirm passwords are stored as `$2a$10$...` bcrypt hashes and never returned in API responses or Pino logs.
- **Final Outcome:** Secure, predictable Express REST foundation with thin HTTP controllers and pure domain services.

---

### Activity 3: SSRF-Protected Health Checker, Monitors CRUD & Batched MongoDB Aggregations

- **What We Built:** `Monitor` and `Check` Mongoose models (with compound and TTL retention indexes), `ssrfGuard.js`, `checkerService.js`, `statsService.js`, `/api/monitors` CRUD + actions (`pause`, `resume`, `check`, `checks`, `checks/export`, `stats`), and `/api/status/:userId`.
- **How Code0 Helped:**
  - Built defense-in-depth SSRF validation (`ssrfGuard.js`) blocking non-HTTP(S) protocols, embedded credentials, `localhost`, RFC 1918 private IPv4 ranges, link-local cloud metadata (`169.254.169.254`), IPv6 loopback/private/IPv4-mapped addresses, private DNS resolutions, and unsafe redirect hops (`beforeRedirect`).
  - Wrote a single batched MongoDB `$match` + `$group` aggregation (`computeUptimeMapForMonitors`) to calculate 24h uptime across monitor lists without N+1 queries, plus RFC 4180 CSV export with formula-injection escaping.
- **What I Independently Verified:**
  - Tested `ssrfGuard` against `ftp://`, `file://`, `169.254.169.254`, `[::1]`, `::ffff:127.0.0.1`, and mocked private DNS records (catching and fixing **BUG-002** on whitespace inside bracketed IPv6 hostnames).
  - Verified strict per-owner isolation (User B receives `404`, never `403`, on User A's monitor), cascade deletion of `Check` and `Incident` documents, nearest-rank `p95` latency math, and sanitized public status output.
- **Final Outcome:** Production-grade monitor management and latency analytics pipeline backed by efficient MongoDB indexes and aggregations.

---

### Activity 4: Incident State Machine, Partial Unique Index Race Safety & Cron Scheduler

- **What We Built:** `Incident` Mongoose model, threshold-based incident state machine (`incidentService.js`), fault-isolated alerting (`alertService.js`), 1-minute `node-cron` + `p-limit(10)` background scheduler (`scheduler.js`), dynamic MongoDB TTL sync (`ensureCheckRetentionIndex`), `/api/dashboard/summary`, and full-stack Vercel Serverless routing (`api/index.js` + `vercel.json`).
- **How Code0 Helped:**
  - Designed a MongoDB **partial unique index** on `{ monitor: 1 }` where `status: { $in: ['open', 'acknowledged'] }` paired with `E11000` race handling so concurrent manual and scheduled checks can never open duplicate active incidents for the same monitor.
  - Added `collMod` synchronization on startup so changing `RETENTION_DAYS` updates MongoDB's TTL index cleanly without `IndexOptionsConflict` crashes.
- **What I Independently Verified:**
  - Verified the full incident lifecycle: 0 incidents after 2 failures, 1 `open` incident on the 3rd consecutive failure, counter increment on the 4th failure, `E11000` DB rejection on concurrent active inserts, and automatic resolution with a timeline note upon the first healthy check.
  - Caught and fixed **BUG-001** (Mongoose 8 recursive `.toJSON()` turning populated `incident.monitor` into `"[object Object]"`).
- **Final Outcome:** Reliable background monitoring and incident automation loop with duplicate-free database guarantees and Vercel-ready serverless API support.

---

### Activity 5: React Frontend Dashboard, Automated Test Suites & Real-World Debugging

- **What We Built:** React 18 + Vite + Tailwind CSS SPA (`client/`) with custom vector `BrandLogo`, collapsible telemetry `Sidebar`, light/dark mode (`ThemeContext`), Axios JWT & `401` interceptors, React Hook Form + Zod validation, Recharts latency charts, all 8 pages, plus 8 Jest backend suites (`71` tests), 6 Vitest + MSW frontend suites (`20` tests), and 1 Playwright E2E smoke test.
- **How Code0 Helped:**
  - Decoupled Axios `401` responses from React Router via an event subscription in `storage.js` (skipping `/auth/login` and `/auth/register` so bad credentials show inline errors instead of triggering a logout loop).
  - Assisted in writing comprehensive unit, integration, component, and E2E tests and isolating platform edge cases.
- **What I Independently Verified:**
  - Ran `npm run test:coverage --workspace=server` (`8/8` suites, `71/71` tests, `95.28%` `services/` statement coverage), `npm run test:client` (`6/6` suites, `20/20` tests), `npm run build` (`0` warnings with split vendor chunks), and `npm run test:e2e` (`1/1` Chromium smoke test).
  - Identified, fixed, and verified **BUG-003** (Node 26 `localStorage` shim), **BUG-004** (`node --watch-path=src` & local `proxy: false`), **BUG-005** (Windows NTFS case collision), **BUG-006** (CI test env bootstrap without `.env`), and **BUG-007** (local dev persistent MongoDB fallback with WiredTiger `fsync` flush & unique React `useId()` SVG gradients).
- **Final Outcome:** Complete, user-friendly, thoroughly tested MERN stack application ready for live demonstration and cloud deployment.
