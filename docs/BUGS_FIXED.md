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
- **How Verified:** Re-ran the Supertest + `mongodb-memory-server` integration suite confirming `GET /api/incidents` and `GET /api/dashboard/summary` return `{ id, name, url, status, method, intervalMinutes }` on populated `incident.monitor`.
- **Test Added:** `server/tests/integration/incidents.test.js` — _"opens an incident exactly at threshold, prevents duplicates, and auto-resolves on recovery"_.

### BUG-002: `normalizeHostname()` preserved spaces inside bracketed IPv6 hostnames (Phase 5)

- **Symptom:** `ssrfGuard.test.js` failed with `Expected: "::1", Received: " ::1 "` for `normalizeHostname('  [ ::1 ]  ')`.
- **Root Cause:** `normalizeHostname()` called `.trim()` _before_ stripping leading/trailing `[` and `]` brackets, so whitespace inside the brackets remained around the normalized address.
- **Fix:** Added a second `.trim()` immediately after `.replace(/^\[|\]$/g, '')` in `server/src/utils/ssrfGuard.js`.
- **How Verified:** Re-ran `npm run test:coverage --workspace=server`; `ssrfGuard.test.js` passed 100% of assertions.
- **Test Added:** `server/tests/unit/ssrfGuard.test.js` — _"strips brackets, whitespace, trailing dots, and lowercases hostnames"_.

### BUG-003: Vitest `afterEach` crashed with `Cannot read properties of undefined (reading 'clear')` on Node 26 (Phase 5)

- **Symptom:** Every frontend Vitest test failed in `src/test/setup.js` on `window.localStorage.clear()`, accompanied by Node warning `ExperimentalWarning: localStorage is not available because --localstorage-file was not provided`.
- **Root Cause:** Running Vitest 2 + `jsdom` 25 on Node.js v26.13.0 exposes Node's experimental Web Storage `localStorage` getter returning `undefined` when `--localstorage-file` is omitted, shadowing `jsdom`'s `window.localStorage`.
- **Fix:** Added a small in-memory `Storage` shim in `client/src/test/setup.js` applied only when `typeof window.localStorage?.clear !== 'function'` (leaving native `jsdom` storage untouched on Node 20 CI runners).
- **How Verified:** Re-ran `npm run test:client` and confirmed all Vitest test suites pass cleanly.
- **Test Added:** `client/src/test/setup.js` exercised across all 6 frontend test suites.

### BUG-004: `node --watch` restarted the Express dev server mid-request on Windows when `node_modules` files loaded (Live Run Audit)

- **Symptom:** During a live `npm run dev` test against `POST /api/auth/login`, the client received `ECONNRESET`, and server logs showed `Change detected in 'node_modules/iconv-lite/encodings/dbcs-data.js' — Restarting 'src/server.js'`.
- **Root Cause:** `server/package.json` ran `node --watch src/server.js` without `--watch-path`, causing Node's file watcher on Windows to monitor imported files inside `node_modules/` and trigger spurious restarts during lazy module loading.
- **Fix:** Scoped the dev watcher strictly to application source via `node --watch-path=src src/server.js` in `server/package.json`, and updated `checkerService.js` to pass `proxy: false` when probing local/private demo URLs so an active `HTTP_PROXY` environment variable never intercepts `localhost` checks.
- **How Verified:** Restarted `npm run dev` and ran live end-to-end requests (`/api/health`, `/api/auth/login`, `/api/dashboard/summary`, `/api/monitors/:id/check`, and `http://localhost:5173/`) with zero restarts and `200 OK` responses.
- **Test Added:** `server/tests/unit/checkerService.test.js` (`proxy: false` behavior on local URLs).

### BUG-005: Case-only filename collision between `authContext.js` and `AuthContext.jsx` broke `vite build` on Windows (Live Run Audit)

- **Symptom:** After extracting `AuthContext` into `client/src/context/authContext.js` to clear an ESLint Fast Refresh warning, `npm run build` failed in Rollup with `"AuthProvider" is not exported by "src/context/authContext.js", imported by "src/App.jsx"`.
- **Root Cause:** On Windows case-insensitive NTFS, `import { AuthProvider } from './context/AuthContext'` resolved to `authContext.js` (`.js` checked before `.jsx`) instead of `AuthContext.jsx`.
- **Fix:** Renamed the context object file to `client/src/context/authContextObject.js` (and followed the same `themeContextObject.js` naming convention for `ThemeContext.jsx`) to avoid case collisions across Windows and Linux.
- **How Verified:** Re-ran `npm run lint` (`0` errors, `0` warnings), `npm run test:client`, and `npm run build` (`vite build` succeeded cleanly).
- **Test Added:** Verified by `npm run build` and `client/src/test/ProtectedRoute.test.jsx` / `LoginPage.test.jsx` / `DashboardPage.test.jsx`.

### BUG-006: Backend Jest integration tests failed on GitHub Actions CI without gitignored `server/.env` (CI Verification)

- **Symptom:** `CI / Lint, Test & Build` failed at `Run backend tests with coverage` with `400 SSRF_BLOCKED` (`Expected: 201, Received: 400`) on `monitors.test.js` and `incidents.test.js` when `server/.env` was absent on clean CI runners.
- **Root Cause:** `server/.env` is gitignored. Integration test files imported `src/app.js` (which loads and freezes `config/env.js`) _before_ importing `tests/helpers/db.js` (where `ALLOW_PRIVATE_TARGETS='true'` was set), and `env.js` did not default `ALLOW_PRIVATE_TARGETS` to `'true'` for `NODE_ENV=test`.
- **Fix:** Added Jest `setupFiles: ['<rootDir>/tests/helpers/env.js']` in `server/jest.config.js` so `NODE_ENV='test'` and `ALLOW_PRIVATE_TARGETS='true'` are initialized before any source file loads, and added the `isTest` default in `server/src/config/env.js`.
- **How Verified:** Tested `jest --runInBand` with `server/.env` absent and confirmed all 8 suites pass on both local Windows and Ubuntu GitHub Actions CI.
- **Test Added:** Verified across all `server/tests/**/*.test.js` without `.env` present.

### BUG-007: Local `npm run seed` / `npm run dev` failed when local `mongod` service was stopped, and embedded shutdown skipped WiredTiger `fsync` (Audit & Polish)

- **Symptom:** Running `npm run seed` or `npm run dev` when no local `mongod` Windows service was listening on `127.0.0.1:27017` exited with `MongooseServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017`. Additionally, stopping an embedded `mongodb-memory-server` instance on Windows right after `Incident.create()` terminated `mongod.exe` before WiredTiger flushed its final checkpoint, and rendering two responsive `<BrandLogo />` components shared a static SVG `<linearGradient id>`.
- **Root Cause:** `server/src/config/db.js` required an external `mongod` listener even in local `development`, Windows `taskkill /F` stopped embedded `mongod.exe` before WiredTiger's journal flush completed, and duplicate static SVG gradient IDs collided with `display: none` mobile headers in Chromium.
- **Fix:** Added `server/src/config/localMongo.js` + fast TCP pre-check and `{ fsync: 1 }` flush in `server/src/config/db.js` (strictly disabled in `production` and `test`) to auto-boot a persistent WiredTiger MongoDB in `.data/mongodb`; switched `BrandLogo.jsx` to React `useId()` unique gradient IDs; and updated `package.json`'s `prepare` script so cloud `npm ci --omit=dev` installs never fail when `husky` is omitted.
- **How Verified:** Ran `npm run seed`, verified `Monitors: 6, Checks: 2014, Incidents: 2` persisted across process restarts, captured all 5 screenshots (`npm run screenshots`), and passed `npm run test:e2e` (`1/1`).
- **Test Added:** `server/tests/integration/monitors.test.js`, `server/tests/integration/incidents.test.js`, `server/tests/integration/auth.test.js`, and `client/src/test/SidebarAndStatus.test.jsx`.
