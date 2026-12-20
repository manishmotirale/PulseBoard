# AI Development Experience — Using Code0 in VS Code

This document records how the **Code0 VS Code extension** was used as a pair-programming assistant while building **PulseBoard**, what was independently verified at every phase, and how full technical ownership was maintained throughout.

---

## How I Worked With Code0 (Methodology)

1. **Small, reviewable phases:** Instead of generating the entire project in one giant prompt, work was split into 8 sequential phases (Phase 0 through Phase 7) on dedicated feature branches (`chore/`, `feat/`, `test/`, `ci/`, `docs/`).
2. **Human-in-the-loop verification:** After every phase, I reviewed the architecture, checked every trade-off, ran automated tests or scripts locally, and committed with Conventional Commits (`husky` + `lint-staged` + `commitlint`).
3. **Strict guardrails:** Zero unapproved libraries, strict `route -> controller -> service -> model` layering, fail-fast Zod env validation, `no-console: "error"`, and real-only bug logging in [`docs/BUGS_FIXED.md`](./BUGS_FIXED.md).

---

## Summary of 5 Key Code0-Assisted Tasks

| #   | Development Activity                              | How Code0 Helped                                                                                                                                                                     | Independently Verified                                                                                                 | Outcome                                                     |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | **Monorepo & Fail-Fast Env Validation** (Phase 0) | Set up npm workspaces, ESLint/Prettier/Husky/commitlint, and Zod `env.js` with explicit `booleanString()` parser avoiding `Boolean("false") === true`.                               | Ran `npm run setup`, `lint`, `format:check`, invalid/valid `commitlint`, and negative `parseEnv()` checks.             | Clean, gated monorepo that fails fast on bad config.        |
| 2   | **Error Pipeline & JWT Auth** (Phase 1)           | Built 8-branch central `errorHandler.js`, Zod `validate()` middleware, Pino log redaction, `app.js`/`server.js` split, and timing-safe bcrypt login.                                 | Exercised `/api/health` and `/api/auth/*` (`200/201/400/401/404/409/422/429`) against `mongodb-memory-server`.         | Uniform API envelopes & zero business logic in controllers. |
| 3   | **SSRF Guard & Health Checker** (Phase 2)         | Implemented `ssrfGuard.js` (IPv4/IPv6/cloud metadata/DNS/redirect hop checks), `checkerService.js`, and single-query `$group` 24h uptime aggregation.                                | Tested `ftp://`, `file://`, `169.254.169.254`, `[::1]`, private DNS records, timeout/refused errors, and `p95` math.   | Defense-in-depth probing with clear error classification.   |
| 4   | **Incident State Machine & Scheduler** (Phase 3)  | Designed MongoDB partial unique index preventing duplicate active incidents, `collMod` TTL index sync, fault-isolated Slack/Discord webhooks, and `node-cron` + `p-limit` scheduler. | Verified threshold transitions, `E11000` race rejection, webhook error swallowing, and seeded dashboard summary.       | Reliable background automation; caught & fixed **BUG-001**. |
| 5   | **Automated Testing & Debugging** (Phase 5)       | Built 8 Jest + Supertest suites (`mongodb-memory-server`) and 6 Vitest + RTL + MSW suites (`onUnhandledRequest: 'error'`).                                                           | Ran coverage (`95.28%` on `services/`, `71/71` pass) and Vitest (`20/20` pass); fixed **BUG-002** through **BUG-008**. | High-confidence automated tests preventing regressions.     |

_(Full phase-by-phase notes including Phase 4 React Frontend and Phase 6 Docker/CI/Playwright follow below.)_

---

## Detailed Phase-by-Phase Log

### Activity 1 (Phase 0): Monorepo Architecture, Quality Gates & Fail-Fast Env Validation

- **Development Task:** Set up a clean npm workspaces monorepo (`server` + `client`), configure unified linting/formatting/commit hooks (ESLint v9 Flat Config, Prettier, Husky, `lint-staged`, `commitlint`), and build fail-fast startup environment validation (`server/src/config/env.js`).
- **How Code0 Helped:**
  - Scaffolded npm workspaces and cross-platform Node helper scripts (`scripts/setup.js`, `scripts/dev.js`) using built-in `node:child_process` and `node --watch` instead of adding `concurrently` or `nodemon`.
  - Configured root `eslint.config.mjs` enforcing `no-console: "error"` on app code while handling Node/Jest globals on `server/` and React/Vitest globals on `client/`.
  - Drafted `server/src/config/env.js` with Zod validation and a custom `booleanString()` parser so `"false"` never coerces to `true` (critical for `ALLOW_PRIVATE_TARGETS=false` in production).
- **What I Independently Verified:**
  - Ran `npm run setup`, re-ran `node scripts/setup.js --env-only` to confirm existing `.env` files were preserved, tested `parseEnv()` with missing secrets and `"false"` booleans, and tested `commitlint` rejection/acceptance.
- **Final Outcome:** Reproducible monorepo skeleton where bad configs fail fast at boot and every commit enforces lint, formatting, and Conventional Commits.

### Activity 2 (Phase 1): Express Error-Handling Pipeline, Reusable Zod Middleware & JWT Authentication

- **Development Task:** Build the core Express 4 backend foundation (`app.js` / `server.js` split, Pino structured logger, MongoDB lifecycle, reusable Zod `validate()` middleware, central `errorHandler`, rate limiters, `User` model, and JWT auth endpoints).
- **How Code0 Helped:**
  - Mapped eight error types (`ApiError`, malformed JSON, `ZodError`, Mongoose `ValidationError`, `CastError`, duplicate key `11000`, JWT errors, unexpected `500`) to one uniform JSON envelope.
  - Added `select: false` on `passwordHash`, `toJSON` cleanup, and dummy bcrypt hash comparison during login to equalize response timing.
  - Separated `app.js` (no listen) from `server.js` (DB connect, listen, `SIGINT`/`SIGTERM` graceful shutdown).
- **What I Independently Verified:**
  - Verified every endpoint and status code (`200`, `201`, `400`, `401`, `404`, `409`, `422`, `429`) against `mongodb-memory-server` + Supertest and checked Pino log redaction of `authorization` and `password`.
- **Final Outcome:** Predictable, secure HTTP and authentication foundation with thin controllers and pure services.

### Activity 3 (Phase 2): SSRF-Protected Health Checker, Monitors CRUD & Batched Uptime Aggregation

- **Development Task:** Implement `Monitor` and `Check` models (compound + TTL indexes), `ssrfGuard`, `checkerService`, `statsService`, `/api/monitors` CRUD + actions, and `/api/demo/flaky`.
- **How Code0 Helped:**
  - Built `ssrfGuard.js` handling protocol restrictions, bracketed IPv6, IPv4-mapped IPv6, RFC 1918 private ranges, cloud metadata (`169.254.169.254`), DNS A/AAAA checks, and Axios `beforeRedirect` hop validation.
  - Classified probe failures into readable reasons (`Timeout`, `DNS lookup failed`, `Connection refused`, `Too many redirects`, `TLS certificate error`, `Wrong status code`).
  - Avoided N+1 queries with a single `$match` + `$group` MongoDB aggregation in `computeUptimeMapForMonitors()`.
- **What I Independently Verified:**
  - Tested SSRF blocking across all restricted schemes/IPs/DNS mocks, checked nearest-rank `p95` math on a 20-element array, confirmed tenant `404` isolation, regex-escaped search, and cascade delete.
- **Final Outcome:** Complete monitor lifecycle, telemetry pipeline, and SSRF defense ready for scheduled automation.

### Activity 4 (Phase 3): Incident State Machine, Partial Unique Index Race Safety & Background Scheduler

- **Development Task:** Build `Incident` model + state machine (`incidentService`), fault-isolated alerting (`alertService`), `node-cron` + `p-limit` scheduler, dynamic TTL sync (`ensureCheckRetentionIndex`), `/api/dashboard/summary`, and `server/scripts/seed.js`.
- **How Code0 Helped:**
  - Enforced a MongoDB partial unique index on `{ monitor: 1 }` where `status in ['open', 'acknowledged']` plus `E11000` handling to guarantee zero duplicate active incidents under race conditions.
  - Implemented `scheduler.js` with `isTickRunning` overlap guard, `p-limit(10)` concurrency cap, 1.5s tick jitter tolerance, `Promise.allSettled` error isolation, and graceful shutdown waiting for in-flight ticks.
  - Added `collMod` TTL index synchronization so changing `RETENTION_DAYS` updates `expireAfterSeconds` cleanly.
- **What I Independently Verified:**
  - Verified threshold opening (0 at 2 fails, 1 at 3 fails, updated at 4 fails), direct `E11000` DB rejection, auto-resolution, Slack/Discord payload compatibility + error swallowing, and seeded dashboard counts. Caught and fixed **BUG-001** (Mongoose recursive `.toJSON()` on populated `incident.monitor`).
- **Final Outcome:** End-to-end backend automation loop with realistic 7-day seeded demo telemetry.

### Activity 5 (Phase 4): React 18 Frontend, Axios 401 Interceptors & Live-Polling Dashboard

- **Development Task:** Build the React 18 + Vite + Tailwind CSS SPA (`client/`) with Axios interceptors, `AuthContext`, `ErrorBoundary`, TanStack Query 30s polling, reusable UI components, and all required pages.
- **How Code0 Helped:**
  - Decoupled Axios `401` logout from React Router via `subscribeUnauthorized()`, exempting `/auth/login` and `/auth/register` to prevent login error loops.
  - Built accessible forms with React Hook Form + Zod and backend `422` field error mapping (`aria-invalid` / `aria-describedby`).
  - Wired centralized TanStack Query cache invalidation across `['monitors']`, `['dashboard']`, and `['incidents']`.
- **What I Independently Verified:**
  - Ran `npm run build`, `npm run lint`, and `npm run format:check`, and traced token persistence, session bootstrap, and `401` redirect flows.
- **Final Outcome:** Responsive, accessible SPA connected to every backend API endpoint.

### Activity 6 (Phase 5): Automated Test Suites (Jest + Supertest + Vitest + MSW) & Real Bug Fixes

- **Development Task:** Build backend unit/integration suites with coverage reporting, frontend component tests with MSW network interception, and the manual testing checklist (`docs/TESTING.md`).
- **How Code0 Helped:**
  - Generated 8 Jest suites (71 tests) and 6 Vitest + RTL + MSW suites (20 tests) testing database constraints, SSRF rules, incident transitions, CSV export, public status pages, single-service static SPA serving, sidebar navigation, dark mode, and UI states.
  - Helped isolate and fix **BUG-002** (`normalizeHostname()` whitespace inside brackets), **BUG-003** (Node 26 experimental `localStorage` shadowing `jsdom`), **BUG-006** (Jest `ALLOW_PRIVATE_TARGETS` initialization in CI without `.env`), and **BUG-008** (embedded persistent dev MongoDB fallback + WiredTiger `fsync` shutdown flush + unique `useId()` SVG gradients).
- **What I Independently Verified:**
  - Ran `npm run test:coverage --workspace=server` (`95.28%` services coverage, `71/71` tests passing even with `.env` absent) and `npm run test:client` (`20/20` passing).
- **Final Outcome:** Strong automated regression safety across backend, DB indexes, security guards, and React components.

### Activity 7 (Phase 6): Multi-Stage Non-Root Docker Compose, GitHub Actions CI & Playwright E2E

- **Development Task:** Containerize the stack (`mongo` + `server` + `client`/Nginx), add GitHub Actions workflows (`ci.yml`, `e2e-screenshots.yml`), Dependabot, PR template, and Playwright smoke test + screenshot automation.
- **How Code0 Helped:**
  - Authored multi-stage non-root Dockerfiles (`USER node`, `nginxinc/nginx-unprivileged`), Nginx `/api/` reverse proxy + SPA fallback, `depends_on: condition: service_healthy`, and CI/E2E workflows with artifact uploads and guaranteed teardown.
  - Diagnosed and fixed **BUG-007** (`npm ci --ignore-scripts` skipping missing `husky` in Docker builds and copying nested `/app/server/node_modules/p-limit`).
- **What I Independently Verified:**
  - Ran `npm run screenshots` and `npm run test:e2e` locally against a live MongoDB + Express + Vite stack (`1/1` Playwright smoke test passed and 4 PNG screenshots captured into `docs/screenshots/`).
  - Verified both GitHub Actions workflows (**`CI`** and **`E2E Smoke Test & Screenshots`**) completed with **`success`** on `main`, confirming `docker compose up --build -d --wait`, `seed.js`, Playwright smoke tests, and Docker image builds all pass end-to-end.
- **Final Outcome:** Reproducible container orchestration and green GitHub Actions CI/E2E pipelines.
