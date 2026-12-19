# AI Development Experience — Using Code0 in VS Code

This document tracks how the **Code0 VS Code extension** was used as a pair-programming assistant while building **PulseBoard**, what was independently verified at each step, and how architectural ownership was maintained throughout the project.

---

## How I Worked With Code0 (Methodology)

1. **Phase-by-phase development:** Instead of generating an entire application in one prompt, work was split into 8 small phases (Phase 0 through Phase 7).
2. **Human-in-the-loop review:** After every phase, I inspected each generated or refactored file, ran verification commands locally, and made sure I could explain every trade-off before committing.
3. **Strict guardrails:** No unapproved third-party packages, strict route -> controller -> service -> model layering, fail-fast Zod validation, and command-verified tests.

---

## Specific Development Activities Assisted by Code0

### Activity 1 (Draft — Phase 0): Monorepo Architecture, Quality Gates & Fail-Fast Env Validation

- **Development Task:** Set up a clean npm workspaces monorepo (`server` + `client`), configure unified linting/formatting/commit hooks (ESLint v9 Flat Config, Prettier, Husky, `lint-staged`, `commitlint`), and build fail-fast startup environment validation (`server/src/config/env.js`).
- **How Code0 Helped:**
  - Scaffolded the npm workspaces structure and cross-platform Node helper scripts (`scripts/setup.js` and `scripts/dev.js`) using built-in `node:child_process` and `node --watch` so we avoided adding extra dependencies like `concurrently` or `nodemon`.
  - Configured a single root `eslint.config.mjs` enforcing `no-console: "error"` on application code while allowing Jest globals in `server/tests/**` and React/Vitest globals in `client/**`.
  - Drafted `server/src/config/env.js` with Zod validation, including a custom `booleanString` parser instead of `z.coerce.boolean()` (because `Boolean("false")` evaluates to `true` in JavaScript, which would dangerously misparse `ALLOW_PRIVATE_TARGETS=false` in production).
- **What I Independently Verified:**
  - Ran `npm run setup` and confirmed `.env`, `server/.env`, and `client/.env` were copied cleanly without overwriting existing files on re-run.
  - Tested `parseEnv()` directly in Node with missing `JWT_SECRET`, invalid `PORT`, and `"false"` boolean strings (`ALLOW_PRIVATE_TARGETS="false"` -> `false`) to verify fail-fast errors and boolean parsing.
  - Tested `npm run lint`, `npm run format:check`, and `npx commitlint` against both an invalid commit message (`"added files"`) and a valid conventional commit message (`"chore: scaffold monorepo and quality tooling"`).
- **Final Outcome:** A reproducible monorepo skeleton where bad environment configs fail immediately at boot with clear diagnostics, and every commit is automatically checked for lint, formatting, and Conventional Commits compliance.

---

### Activity 2 (Draft — Phase 1): Express Error-Handling Pipeline, Reusable Zod Middleware & JWT Authentication

- **Development Task:** Build the core Express 4 backend foundation (`app.js` / `server.js` split, Pino structured logger, MongoDB connection lifecycle, reusable Zod `validate()` middleware, central `errorHandler`, `express-rate-limit` middlewares, `User` model, and `register` / `login` / `me` JWT authentication endpoints).
- **How Code0 Helped:**
  - Designed the central `errorHandler.js` mapping eight distinct failure modes (`ApiError`, malformed JSON `SyntaxError`, `ZodError`, Mongoose `ValidationError`, `CastError`, MongoDB `E11000` duplicate key, JWT `TokenExpiredError` / `JsonWebTokenError`, and unexpected `500` errors) into one uniform `{ success: false, error: { code, message, details? } }` envelope.
  - Structured `authService.js` strictly free of Express `req`/`res` objects, adding `select: false` on `User.passwordHash`, a `toJSON` transform that strips `_id`/`__v`/`passwordHash`, and a dummy bcrypt hash comparison during login when an email is absent to mitigate timing-based account enumeration.
  - Separated `app.js` (middleware + routes only) from `server.js` (`connectDb`, `app.listen`, and `SIGINT`/`SIGTERM` graceful shutdown with a 10s force-exit safeguard) so Supertest can test endpoints in-memory without port conflicts.
- **What I Independently Verified:**
  - Exercised every Phase 1 endpoint against a real MongoDB instance (`mongodb-memory-server` + Supertest): confirmed `GET /api/health` (`200`), `POST /api/auth/register` (`201` + verified `passwordHash` is omitted in API JSON but stored as a `$2a$10$...` bcrypt hash in MongoDB), duplicate registration (`409`), invalid payloads (`422` with field-level `details`), malformed JSON (`400`), wrong login credentials (`401`), authenticated `GET /api/auth/me` (`200`), missing/invalid JWT (`401`), unknown routes (`404`), and rate-limit exceeded (`429`).
  - Checked Pino log redaction rules to confirm `req.headers.authorization` and `password` fields are censored as `[REDACTED]`.
- **Final Outcome:** A secure, well-layered authentication and HTTP foundation where controllers contain zero business logic and every error produces a predictable REST status code and envelope.

---

### Activity 3 (Draft — Phase 2): SSRF-Protected Health Checker, Monitors CRUD & Batched Uptime Aggregation

- **Development Task:** Implement `Monitor` and `Check` Mongoose models (with compound and TTL retention indexes), `ssrfGuard`, `checkerService`, `statsService` (uptime %, avg, p95, series), full `/api/monitors` CRUD + actions, and `/api/demo/flaky`.
- **How Code0 Helped:**
  - Built `ssrfGuard.js` covering protocol restrictions (`http`/`https` only), bracketed IPv6 host normalization (`[::1]` -> `::1`), IPv4-mapped IPv6 (`::ffff:127.0.0.1`), RFC 1918 private ranges, link-local / cloud instance metadata (`169.254.169.254`), DNS A/AAAA resolution checks, and Axios `beforeRedirect` hop inspection.
  - Structured `checkerService.js` with `performance.now()` latency timing and deterministic failure classification (`Timeout`, `DNS lookup failed`, `Connection refused`, `Too many redirects`, `TLS certificate error`, and `Wrong status code`).
  - Used a single MongoDB `$match` + `$group` aggregation in `statsService.computeUptimeMapForMonitors()` so paginated `GET /api/monitors` enriches every row with 24h uptime in 1 query rather than N+1 queries.
- **What I Independently Verified:**
  - Tested `ssrfGuard` directly against `ftp://`, `file://`, `localhost`, `127.0.0.1`, `10.0.0.12`, `169.254.169.254`, `[::1]`, `[::ffff:127.0.0.1]`, and mocked private DNS A-records with `ALLOW_PRIVATE_TARGETS=false`, confirming all were blocked while public IPs succeeded.
  - Verified nearest-rank `p95` and `uptimePercentage` math on a known 20-element dataset (`10..200ms` -> `avg: 105ms`, `p95: 190ms`, `19/20 up -> 95%`).
  - Verified tenant isolation (User B receives `404`, not `403`, on User A's monitor), regex-special-character search (`?mode=down`), manual `POST /api/monitors/:id/check` against live `/api/demo/flaky`, and cascade deletion of `Check` documents in MongoDB.
- **Final Outcome:** Complete monitor lifecycle, telemetry collection, and SSRF defense ready for the Phase 3 scheduler and incident state machine.

---

### Activity 4 (Draft — Phase 3): Incident State Machine, Partial Unique Index Race Safety & Background Scheduler

- **Development Task:** Build the `Incident` model and threshold state machine (`incidentService`), fault-isolated Slack/Discord webhook + Pino alerting (`alertService`), `node-cron` + `p-limit` background scheduler (`scheduler.js`), dynamic MongoDB TTL retention sync (`ensureCheckRetentionIndex`), `/api/dashboard/summary`, and `server/scripts/seed.js`.
- **How Code0 Helped:**
  - Designed the `Incident` schema with a MongoDB **partial unique index** (`{ monitor: 1 }` where `status: { $in: ['open', 'acknowledged'] }`) plus `E11000` duplicate-key recovery in `incidentService.evaluateCheckOutcome()`, guaranteeing at the database engine level that two concurrent checks can never open two active incidents for the same monitor.
  - Structured `scheduler.js` with a module-level overlap guard (`isTickRunning`), `p-limit` concurrency bounding, a 1.5s cron-tick jitter tolerance for 1-minute monitors, `Promise.allSettled` per-monitor error isolation, and in-flight tick awaiting during `stopScheduler()` graceful shutdown.
  - Added `Check.ensureCheckRetentionIndex()` using MongoDB `collMod` so changing `RETENTION_DAYS` in `.env` updates `expireAfterSeconds` dynamically without throwing `IndexOptionsConflict`.
- **What I Independently Verified:**
  - Tested the full state machine against `mongodb-memory-server`: confirmed 2 consecutive failures open `0` incidents, failure #3 opens `1` incident, failure #4 updates `failedChecks: 4` without duplicating, a direct concurrent `Incident.create()` on the same monitor is rejected by MongoDB with `E11000`, and the first `up` check auto-resolves the incident.
  - Verified `sendIncidentAlert()` delivers Slack (`text`) + Discord (`content`) JSON payloads and swallows simulated HTTP `500` webhook failures without throwing.
  - Ran `seedDemoData()` and verified `GET /api/dashboard/summary` returns exact status counts (`6` total: `4` up, `1` down, `1` paused), `1` active open incident, and ~7 days of historical checks.
- **Final Outcome:** Complete backend automation loop (scheduled checks -> threshold incident open/resolve -> fault-isolated alerts -> TTL cleanup -> dashboard summary + realistic seed dataset).

---

### Activity 5 (Draft — Phase 4): React 18 Frontend, Axios 401 Interceptors & Live-Polling Dashboard

- **Development Task:** Build the complete React 18 + Vite + Tailwind CSS SPA inside `client/`, including the Axios API layer with JWT & `401` interceptors, `AuthContext`, `ErrorBoundary`, TanStack Query hooks with 30-second live polling, reusable UI components, and all required pages (Login, Register, Dashboard, Monitors list/form/detail with Recharts, Incidents list/detail with timeline notes, and 404).
- **How Code0 Helped:**
  - Wired `client/src/api/client.js` with a request interceptor (attaching `Authorization: Bearer <token>`) and a response interceptor that triggers `clearAuthStorage()` + `notifyUnauthorized()` on `401` responses while **exempting** `/auth/login` and `/auth/register` so bad credentials show inline form errors instead of triggering a logout loop.
  - Designed `MonitorForm.jsx` with React Hook Form + Zod validation (`zodResolver`), `extractFieldErrors()` mapping backend `422` validation `details` directly onto form inputs, and accessible `aria-invalid` / `aria-describedby` attributes.
  - Structured TanStack Query hooks (`useMonitors.js`, `useIncidents.js`) with a shared `LIVE_POLL_INTERVAL_MS = 30000` refetch interval and centralized cache invalidation across `['monitors']`, `['dashboard']`, and `['incidents']` on every mutation.
- **What I Independently Verified:**
  - Ran `npm run build` (`vite build`) to verify clean production bundling with zero missing imports or CSS/PostCSS errors.
  - Ran `npm run lint` and `npm run format:check` across both workspaces to verify React Hooks rules, `react-refresh` export hygiene, and `no-console: "error"`.
  - Reviewed `client/src/routes/ProtectedRoute.jsx`, `client/src/context/AuthContext.jsx`, and `client/src/utils/storage.js` to confirm token persistence, session bootstrap, and `401` logout redirection flow without circular imports.
- **Final Outcome:** A responsive, accessible, production-built React dashboard connected to every PulseBoard backend endpoint, ready for automated Vitest/RTL/MSW testing in Phase 5.

---

### Activity 6 (Draft — Phase 5): Automated Test Suites (Jest + Supertest + Vitest + MSW) & Real Bug Fixes

- **Development Task:** Build the automated backend unit/integration suite (`server/tests/`) with code coverage reporting, the frontend component test suite (`client/src/test/`) with MSW network interception, and the manual testing matrix (`docs/TESTING.md`).
- **How Code0 Helped:**
  - Wrote 8 Jest test suites (68 tests) covering `ssrfGuard`, `checkerService`, `statsService`, `alertService`, `errorHandler`, `auth` API, `monitors` CRUD/isolation/cascade delete, and the `incidents` state machine / partial unique index race safety / scheduler / TTL sync.
  - Wrote 5 Vitest + React Testing Library + MSW suites (18 tests) covering `StatusBadge`, `ProtectedRoute`, `LoginPage`, `MonitorForm`, and `DashboardPage` loading/empty/error/data states with `onUnhandledRequest: 'error'`.
  - Diagnosed and fixed two real defects uncovered immediately by the test run: **BUG-002** (`normalizeHostname()` leaving spaces inside bracketed IPv6 hostnames) and **BUG-003** (Node 26 experimental `localStorage` getter shadowing `jsdom`'s storage in Vitest).
- **What I Independently Verified:**
  - Ran `npm run test:coverage --workspace=server`: verified `8 / 8` suites (`68 / 68` tests) pass with **`95.37%` statement coverage on `services/`** (`91.28%` overall targeted modules).
  - Ran `npm run test:client`: verified `5 / 5` suites (`18 / 18` tests) pass cleanly.
  - Recorded only real defects encountered during execution in `docs/BUGS_FIXED.md` (`BUG-001` through `BUG-003`) and left `Actual` / `Pass/Fail` blank in `docs/TESTING.md` pending manual verification.
- **Final Outcome:** High-confidence automated test coverage across backend APIs, database constraints, security guards, and React UI states.

---

### Activity 7 (Draft — Phase 6): Multi-Stage Non-Root Docker Compose, GitHub Actions CI & Playwright E2E

- **Development Task:** Containerize the full MERN stack (`mongo` + `server` + `client` behind Nginx), add GitHub Actions workflows (`ci.yml` and `e2e-screenshots.yml`), configure Dependabot + PR template, and implement the Playwright E2E smoke test and automated screenshot script.
- **How Code0 Helped:**
  - Wrote multi-stage Dockerfiles running strictly as non-root users (`USER node` for `server/Dockerfile`, `nginxinc/nginx-unprivileged` UID `101` for `client/Dockerfile`) with container `HEALTHCHECK` probes and `depends_on: condition: service_healthy`.
  - Configured `client/nginx.conf` to reverse-proxy `/api/` to `http://server:5000/api/` so the browser communicates over a single origin (`http://localhost:8080`) with zero CORS misconfiguration inside Docker, plus SPA `try_files` fallback and immutable caching for fingerprinted `/assets/`.
  - Authored `ci.yml` (Node 20 cache, lint, format check, backend coverage artifact, frontend tests, Vite build, and Docker image build check) and `e2e-screenshots.yml` (Compose stack startup, seeding, Playwright smoke test, screenshot artifacts, and guaranteed teardown with `if: always()`).
- **What I Independently Verified:**
  - Validated `docker-compose.yml` syntax via `docker compose config -q`.
  - Ran `npm run format:check` and `npm run lint` across all new workflow, Docker-helper, and Playwright files.
  - Checked Docker daemon availability and Playwright configuration locally.
- **Final Outcome:** Reproducible one-command container orchestration and automated CI/E2E quality gates ready for GitHub submission and Final Audit.

---

_(Final README and documentation polish will be completed in Phase 7.)_
