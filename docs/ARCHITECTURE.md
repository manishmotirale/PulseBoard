# PulseBoard Architecture

## 1. System Overview

PulseBoard is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) uptime monitoring and incident tracking platform organized as a lightweight npm workspaces monorepo (`server` and `client`).

```mermaid
flowchart LR
  Browser["React 18 SPA + Dark Mode (client/)"] -->|"REST JSON / CSV + Bearer JWT"| API["Express 4 API (server/)"]
  PublicViewer["Public Status Viewer (/status/:userId)"] -->|"Read-Only GET /api/status/:userId"| API
  API -->|"Mongoose 8"| Mongo[("MongoDB 7")]
  Cron["node-cron Scheduler (1m tick)"] -->|"p-limit(10)"| Checker["checkerService + ssrfGuard"]
  Checker -->|"HTTP GET/HEAD"| Targets["Monitored HTTP/HTTPS Endpoints"]
  Checker -->|"Save Check & Update Monitor"| Mongo
  Checker -->|"Threshold State Machine"| Incidents["incidentService"]
  Incidents -->|"Partial Unique Index"| Mongo
  Incidents -->|"Webhook + Pino Log"| Alerts["alertService"]
```

## 2. Backend Layering Rule

Every feature on the backend strictly follows a four-layer separation of concerns:

1. **Routes (`server/src/routes/`)**: Map HTTP verbs and paths to middleware (`auth`, `rateLimiters`, `validate`) and controller handlers.
2. **Controllers (`server/src/controllers/`)**: Extract validated `req.body` / `req.query` / `req.params` / `req.user`, call one or more service functions, and return standardized JSON envelopes (`{ success: true, data, meta? }`). **No business logic lives in controllers.**
3. **Services (`server/src/services/`)**: Implement pure domain logic (password hashing, SSRF validation, HTTP probing, incident threshold transitions, webhook dispatch, percentile calculations). **No `req` or `res` HTTP objects enter services.**
4. **Models (`server/src/models/`)**: Define Mongoose schemas, indexes (compound query indexes, TTL retention index, partial unique active-incident index), and document timestamps.

Separating `server/src/app.js` (Express wiring + optional `SERVE_STATIC_CLIENT` SPA hosting without `app.listen`) from `server/src/server.js` (stateful DB bootstrap with automatic local dev embedded MongoDB fallback, TTL index sync, scheduler startup, HTTP listen, and `SIGINT`/`SIGTERM` graceful shutdown) and `api/index.js` (Vercel Serverless Function entry point with warm MongoDB connection caching) lets Supertest exercise the API in-memory during automated tests and lets the exact same Express pipeline deploy seamlessly to Vercel.

## 3. Dependency Justification (Every Library Explained)

To keep the dependency tree lean and auditable, every package in the repository has a single, clear responsibility:

### Root Workspace (`package.json`)

| Package                           | Why it is included                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `eslint`                          | Static code analysis across backend CommonJS and frontend React ESM files.                |
| `@eslint/js`                      | Official ESLint core recommended rule presets for Flat Config.                            |
| `globals`                         | Standard Node, Browser, and Jest global identifier tables for ESLint v9.                  |
| `eslint-plugin-react`             | JSX and React component linting rules for the `client` workspace.                         |
| `eslint-plugin-react-hooks`       | Enforces React Rules of Hooks and effect dependency arrays.                               |
| `eslint-plugin-react-refresh`     | Verifies component exports remain compatible with Vite Fast Refresh.                      |
| `eslint-config-prettier`          | Turns off ESLint stylistic rules that would conflict with Prettier.                       |
| `prettier`                        | Enforces uniform code formatting across JS, JSX, JSON, CSS, YAML, and Markdown.           |
| `husky`                           | Installs Git `pre-commit` and `commit-msg` hooks automatically on `npm install`.          |
| `lint-staged`                     | Runs ESLint and Prettier strictly on staged files before each commit.                     |
| `@commitlint/cli`                 | Checks Git commit messages against Conventional Commits formatting.                       |
| `@commitlint/config-conventional` | Standard Conventional Commits rules (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`). |
| `@playwright/test`                | End-to-end browser smoke testing against the live MERN stack.                             |

_(Note: Cross-platform concurrent dev execution uses a 55-line built-in Node `child_process.spawn` script in `scripts/dev.js`, avoiding an extra `concurrently` dependency.)_

### Backend (`server/package.json`)

| Package                 | Why it is included                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `express`               | Minimalist HTTP server, middleware pipeline, and REST API router (Express 4).                            |
| `mongoose`              | MongoDB schema modeling, query building, TTL retention index, and partial unique indexes.                |
| `zod`                   | Runtime schema validation for startup environment variables and all incoming HTTP inputs.                |
| `jsonwebtoken`          | Signs and verifies stateless JWT bearer tokens for user authentication.                                  |
| `bcryptjs`              | Pure-JavaScript bcrypt password hashing with salt rounds (no native C++ build friction).                 |
| `helmet`                | Sets secure HTTP headers to mitigate XSS, clickjacking, and MIME-sniffing.                               |
| `cors`                  | Restricts cross-origin browser requests to configured origins in `CORS_ORIGINS`.                         |
| `express-rate-limit`    | Throttles general API traffic (100/15m) and authentication endpoints (10/15m).                           |
| `axios`                 | Performs outbound monitor HTTP probes (with strict timeouts/redirect caps) and webhook POSTs.            |
| `node-cron`             | Schedules the 1-minute background tick that evaluates due monitors.                                      |
| `p-limit`               | Bounds concurrent outbound health checks (default 10) to avoid socket saturation (`v3` for CJS support). |
| `pino`                  | Low-overhead structured JSON logger replacing `console.log` across the backend.                          |
| `pino-http`             | Express middleware attaching correlation metadata and structured request/response logs.                  |
| `dotenv`                | Loads local `server/.env` variables into `process.env` during development.                               |
| `jest`                  | Backend unit and integration test runner, assertion library, and module mocking tool.                    |
| `supertest`             | Sends real HTTP requests against the in-memory Express `app` in integration tests.                       |
| `mongodb-memory-server` | Runs an isolated, disposable MongoDB server so tests never touch local or production data.               |

_(Note: Dev hot-reloading uses Node 20+'s built-in `node --watch`, avoiding `nodemon`.)_

### Frontend (`client/package.json`)

| Package                       | Why it is included                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `react`                       | Component-driven UI library (React 18).                                                  |
| `react-dom`                   | Browser DOM renderer for React 18.                                                       |
| `react-router-dom`            | Declarative client-side routing, nested layouts, and protected route guards.             |
| `axios`                       | Centralized API client with JWT request injection and `401` auto-logout interceptors.    |
| `@tanstack/react-query`       | Server-state caching, loading/error states, mutation invalidation, and 30s live polling. |
| `react-hook-form`             | Accessible, low-re-render form state and field error management.                         |
| `@hookform/resolvers`         | Connects Zod schemas directly to React Hook Form validation.                             |
| `zod`                         | Client-side form validation rules consistent with backend validation schemas.            |
| `recharts`                    | Responsive SVG line charts for 24h, 7d, and 30d monitor latency series.                  |
| `react-hot-toast`             | Non-intrusive toast notifications for user feedback and server errors.                   |
| `vite`                        | Fast ESM local dev server and optimized production asset bundler.                        |
| `@vitejs/plugin-react`        | Enables JSX compilation and React Fast Refresh inside Vite.                              |
| `tailwindcss`                 | Utility-first CSS styling for a clean, responsive dashboard layout.                      |
| `postcss`                     | CSS transformation pipeline required by Tailwind CSS.                                    |
| `autoprefixer`                | Automatically adds browser vendor prefixes during CSS builds.                            |
| `vitest`                      | Fast Vite-native test runner for React components and utilities.                         |
| `jsdom`                       | Browser DOM simulation environment for running React tests in Node.                      |
| `@testing-library/react`      | Renders components and queries the DOM the way real users and screen readers do.         |
| `@testing-library/jest-dom`   | Adds expressive DOM matchers such as `toBeInTheDocument()` and `toBeDisabled()`.         |
| `@testing-library/user-event` | Simulates realistic user typing, clicking, and form submission in tests.                 |
| `msw`                         | Intercepts frontend HTTP requests at the network layer during component tests.           |
