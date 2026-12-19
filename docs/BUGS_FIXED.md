# Bugs Identified and Fixed During Development

> **Integrity Rule:** Only real defects encountered during implementation, testing, or integration are recorded here. Do not add hypothetical or fabricated entries.

## Entry Template

```markdown
### BUG-XXX: Short descriptive title (Phase X)

- **Symptom:** What failed, threw an error, or behaved unexpectedly.
- **Root Cause:** Why it happened under the hood.
- **Fix:** Specific code or configuration change applied.
- **How Verified:** Exact command or manual steps used to confirm the fix.
- **Test Added:** Automated test file and test case preventing regression.
```

---

## Recorded Bugs

### BUG-001: Populated `incident.monitor` serialized as `"[object Object]"` in `GET /api/incidents` (Phase 3)

- **Symptom:** During Phase 3 end-to-end verification of `GET /api/incidents?status=open`, `incident.monitor` came back as the string `"[object Object]"` instead of the populated monitor object (`incident.monitor.name` evaluated to `undefined`).
- **Root Cause:** In Mongoose 8, calling `.toJSON()` on an `Incident` document recursively runs `.toJSON()` on populated child `Monitor` documents **before** running `Incident`'s `toJSON.transform`. Because `Monitor`'s `toJSON.transform` had already renamed `_id` -> `id` and deleted `_id`, `Incident`'s check `if (ret.monitor && typeof ret.monitor === 'object' && ret.monitor._id)` evaluated to `false` and fell into `else if (ret.monitor) { ret.monitor = ret.monitor.toString(); }`, calling `Object.prototype.toString()` on the plain monitor object.
- **Fix:** Updated `toJSON.transform` in `server/src/models/Incident.js` (and `Monitor.js` for `owner`) to distinguish unpopulated `mongoose.Types.ObjectId` instances (`!(ret.monitor instanceof mongoose.Types.ObjectId)`) from populated objects and preserve `(ret.monitor.id || ret.monitor._id).toString()`.
- **How Verified:** Re-ran the Phase 3 Supertest + `mongodb-memory-server` verification suite and Phase 5 Jest integration tests confirming `GET /api/incidents` and `GET /api/dashboard/summary` return `{ id, name, url, status, method, intervalMinutes }` on populated `incident.monitor`.
- **Test Added:** `server/tests/integration/incidents.test.js` — _"opens an incident exactly at threshold, prevents duplicates, and auto-resolves on recovery"_ (regression assertion on `listRes.body.data.incidents[0].monitor`).

### BUG-002: `normalizeHostname()` preserved spaces inside bracketed IPv6 hostnames (Phase 5)

- **Symptom:** `ssrfGuard.test.js` failed with `Expected: "::1", Received: " ::1 "` for `normalizeHostname('  [ ::1 ]  ')`.
- **Root Cause:** `normalizeHostname()` called `.trim()` _before_ stripping leading/trailing `[` and `]` brackets, so whitespace inside the brackets remained around the normalized address.
- **Fix:** Added a second `.trim()` immediately after `.replace(/^\[|\]$/g, '')` in `server/src/utils/ssrfGuard.js`.
- **How Verified:** Re-ran `npm run test:coverage --workspace=server`; `ssrfGuard.test.js` passed all 100% of assertions.
- **Test Added:** `server/tests/unit/ssrfGuard.test.js` — _"strips brackets, whitespace, trailing dots, and lowercases hostnames"_.

### BUG-003: Vitest `afterEach` crashed with `Cannot read properties of undefined (reading 'clear')` on Node 26 (Phase 5)

- **Symptom:** Every frontend Vitest test failed in `src/test/setup.js:13` on `window.localStorage.clear()`, accompanied by Node warning `ExperimentalWarning: localStorage is not available because --localstorage-file was not provided`.
- **Root Cause:** Running Vitest 2 + `jsdom` 25 on Node.js v26.13.0 exposes Node's experimental Web Storage `localStorage` getter returning `undefined` when `--localstorage-file` is omitted, shadowing `jsdom`'s `window.localStorage`.
- **Fix:** Added a small in-memory `Storage` shim in `client/src/test/setup.js` applied only when `typeof window.localStorage?.clear !== 'function'` (leaving native `jsdom` storage untouched on Node 20 CI runners).
- **How Verified:** Re-ran `npm run test:client` and confirmed all 5 Vitest test files pass cleanly.
- **Test Added:** `client/src/test/setup.js` exercised across all 5 frontend test suites (`StatusBadge`, `ProtectedRoute`, `LoginPage`, `MonitorForm`, `DashboardPage`).

### BUG-004: `node --watch` restarted the Express dev server mid-request on Windows when `node_modules` files loaded (Live Run Audit)

- **Symptom:** During a live `npm run dev` test against `POST /api/auth/login`, the client received `ECONNRESET`, and server logs showed `Change detected in 'node_modules/iconv-lite/encodings/dbcs-data.js' — Restarting 'src/server.js'` (plus earlier restarts on `express-rate-limit` and `axios`).
- **Root Cause:** `server/package.json` ran `node --watch src/server.js` without `--watch-path`, causing Node's file watcher on Windows to monitor imported files inside `node_modules/` and trigger spurious restarts during lazy module loading.
- **Fix:** Scoped the dev watcher strictly to application source via `node --watch-path=src src/server.js` in `server/package.json` (and removed Node 26 `DEP0190` warning in `scripts/dev.js`). Also updated `checkerService.js` to pass `proxy: false` when probing local/private demo URLs so an active `HTTP_PROXY` environment variable never intercepts `localhost` checks.
- **How Verified:** Restarted `npm run dev` on `D:` drive and ran live end-to-end requests (`/api/health`, `/api/auth/login`, `/api/dashboard/summary`, `/api/monitors/:id/check`, and `http://localhost:5173/`) with zero restarts and `200 OK` responses.
- **Test Added:** Live end-to-end verification + `server/tests/unit/checkerService.test.js` (`proxy: false` behavior on local URLs).

### BUG-005: Case-only filename collision between `authContext.js` and `AuthContext.jsx` broke `vite build` on Windows (Live Run Audit)

- **Symptom:** After extracting `AuthContext` into `client/src/context/authContext.js` to clear an ESLint Fast Refresh warning, `npm run build` failed in Rollup with `"AuthProvider" is not exported by "src/context/authContext.js", imported by "src/App.jsx"`.
- **Root Cause:** On Windows case-insensitive NTFS, `import { AuthProvider } from './context/AuthContext'` resolved to `authContext.js` (`.js` checked before `.jsx`) instead of `AuthContext.jsx`.
- **Fix:** Renamed the context object file to `client/src/context/authContextObject.js` (removing the case collision across both Windows NTFS and Linux) and updated its imports in `AuthContext.jsx`, `useAuth.js`, and `testUtils.jsx`.
- **How Verified:** Re-ran `npm run lint` (`0` errors, `0` warnings), `npm run test:client` (`18/18`), and `npm run build` (`vite build` succeeded cleanly).
- **Test Added:** Verified by `npm run build` and `client/src/test/ProtectedRoute.test.jsx` / `LoginPage.test.jsx` / `DashboardPage.test.jsx`.

### BUG-006: Backend Jest integration tests failed on GitHub Actions CI without gitignored `server/.env` (Post-Push CI)

- **Symptom:** `CI / Lint, Test & Build` failed at `Run backend tests with coverage` with `400 SSRF_BLOCKED` (`Expected: 201, Received: 400`) on `monitors.test.js` and `incidents.test.js`, even though all 69 tests passed locally.
- **Root Cause:** `server/.env` is gitignored and absent in CI runners. Integration test files imported `src/app.js` (which loads and freezes `config/env.js`) _before_ importing `tests/helpers/db.js` (where `ALLOW_PRIVATE_TARGETS='true'` was set), and `env.js` did not default `ALLOW_PRIVATE_TARGETS` to `'true'` for `NODE_ENV=test`.
- **Fix:** Added Jest `setupFiles: ['<rootDir>/tests/helpers/env.js']` in `server/jest.config.js` so `NODE_ENV='test'` and `ALLOW_PRIVATE_TARGETS='true'` are initialized before any source file loads, and added the `isTest` default in `server/src/config/env.js`.
- **How Verified:** Temporarily moved `server/.env` aside locally and ran `jest --runInBand` across all 8 suites (`8/8` suites, `69/69` tests passed).
- **Test Added:** Verified across all `server/tests/**/*.test.js` without `.env` present.

### BUG-007: Docker builds failed on `prepare: husky` and omitted nested `server/node_modules` (Post-Push CI)

- **Symptom:** `E2E Smoke Test & Screenshots` failed in `Start full stack with Docker Compose` because `npm ci --workspace=@pulseboard/server --omit=dev` ran root `"prepare": "husky"` when `husky` was omitted (`husky: not found`). Additionally, workspace hoisting placed `p-limit@3.1.0` inside `server/node_modules` rather than root `node_modules`.
- **Root Cause:** Docker builds omit devDependencies (`husky`) and exclude `.git/`, yet `npm ci` runs `prepare` unless `--ignore-scripts` is passed. Also `server/Dockerfile` only copied `/app/node_modules` and not `/app/server/node_modules`.
- **Fix:** Added `--ignore-scripts` to `npm ci` in both `server/Dockerfile` and `client/Dockerfile`, and copied `/app/server/node_modules` in `server/Dockerfile` (using `mkdir -p` so it succeeds even when empty).
- **How Verified:** Simulated both workspace `npm ci --ignore-scripts` installs and `npm run build --workspace=@pulseboard/client` in an isolated clean directory on `D:` drive (`EXIT_CODE=0`).
- **Test Added:** Validated via `.github/workflows/ci.yml` (`Docker Build Check`) and `.github/workflows/e2e-screenshots.yml`.

### BUG-008: Local `npm run seed` / `npm run dev` failed without external `mongod`, and embedded shutdown skipped final WiredTiger `fsync` (Audit & Polish)

- **Symptom:** Running `npm run seed` or `npm run dev` on a machine without a running local `mongod` or Docker `mongo:7` container exited with `MongooseServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017` (`Failed to start PulseBoard API server`). Additionally, when stopping a persistent embedded `mongodb-memory-server` instance on Windows right after `Incident.create()`, `taskkill /F` terminated `mongod.exe` before WiredTiger's 100ms journal checkpoint flushed the final collection.
- **Root Cause:** `server/src/config/db.js` required an external MongoDB listener on `127.0.0.1:27017` even in local `development`, and `mongodb-memory-server` stops Windows `mongod.exe` forcibly without issuing an `fsync` admin command first. Furthermore, rendering two responsive `<BrandLogo />` instances on the same page shared a static SVG `<linearGradient id="...">`, causing Chromium to resolve `fill="url(#...)"` against the `display: none` mobile header.
- **Fix:** Added `server/src/config/localMongo.js` + fast TCP pre-check and `{ fsync: 1 }` flush in `server/src/config/db.js` (strictly disabled in `production` and `test`) to auto-boot a persistent WiredTiger MongoDB in `.data/mongodb` and auto-seed when empty; switched `BrandLogo.jsx` to React `useId()` unique gradient IDs; and updated `scripts/e2e.js` and `scripts/screenshots.js` to auto-start the local stack when needed.
- **How Verified:** Ran `npm run seed`, verified `Monitors: 6, Checks: 2014, Incidents: 2` persisted across process restarts, captured all 5 Playwright screenshots (`npm run screenshots`), and ran `npm run test:e2e` (`1/1` passed).
- **Test Added:** `server/tests/integration/monitors.test.js`, `server/tests/integration/incidents.test.js`, and `client/src/test/SidebarAndStatus.test.jsx`.
