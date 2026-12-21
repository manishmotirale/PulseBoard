# PulseBoard Testing, Debugging & Known Limitations

Covers all Section 3 requirements of the Frigga Cloud MERN Stack Assessment: automated test suites, manual workflow verification, real bugs identified and fixed during development, and known engineering limitations.

---

## 1. Automated Test Summary (`92` Tests Across 3 Layers)

### A. Backend (`server/` — Jest + Supertest + `mongodb-memory-server`)

Run: `npm run test:coverage --workspace=server`

- **Suites:** `8 / 8` passed (**`71 / 71` tests**)
- **Overall Targeted Coverage:** `91.61%` statements | `95.00%` functions | `91.73%` lines
- **Services Coverage (`server/src/services/`):** **`95.28%` statements | `98.33%` functions | `95.69%` lines**
  - `alertService.js`: `100%` statements / `100%` lines
  - `errorHandler.js`: `100%` statements / `100%` lines
  - `monitorService.js`: `98.19%` statements / `98.19%` lines
  - `authService.js`: `96.66%` statements / `96.66%` lines
  - `statsService.js`: `96.63%` statements / `98.19%` lines
  - `checkerService.js`: `95.45%` statements / `95.45%` lines
  - `ssrfGuard.js`: `94.00%` statements / `94.18%` lines
  - `incidentService.js`: `87.34%` statements / `87.34%` lines
- **Database & Vercel Serverless Verification:** Verifies bcrypt password hashing in MongoDB, per-tenant `{ owner }` isolation (`404` on foreign IDs), cascade deletion of `Check` and `Incident` documents, partial unique index `E11000` race protection, dynamic `collMod` TTL retention sync, and direct routing/CORS handling through `api/index.js`.

### B. Frontend (`client/` — Vitest + React Testing Library + MSW)

Run: `npm run test:client`

- **Suites:** `6 / 6` passed (**`20 / 20` tests**)
  - `StatusBadge.test.jsx` — all 7 monitor & incident status badge variants
  - `ProtectedRoute.test.jsx` — unauthenticated redirect to `/login` and authenticated outlet rendering
  - `LoginPage.test.jsx` — inline Zod validation errors and `401` server alert display
  - `MonitorForm.test.jsx` — URL protocol validation, tag normalization, numeric coercion, backend `422` field error mapping
  - `DashboardPage.test.jsx` — MSW-mocked loading, empty, `500` error, and populated dashboard states
  - `SidebarAndStatus.test.jsx` — custom vector `BrandLogo`, collapsible telemetry `Sidebar`, live `/api/health` badge, Dark Mode toggle, and unauthenticated `PublicStatusPage`

### C. End-to-End Browser Smoke Test (`e2e/` — Playwright Chromium)

Run: `npm run test:e2e`

- **Suite:** `1 / 1` passed (`register -> create monitor -> Check now -> verify on Dashboard`) against an isolated disposable database (`pulseboard_e2e`) so live MongoDB Atlas data is never polluted.

---

## 2. Major Workflows Verification Matrix

| #   | Workflow                                  | Steps                                                                     | Expected Outcome                                                               |
| --- | ----------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | User registration                         | Open `/register`, enter valid name/email/password, submit                 | Creates bcrypt-hashed user, stores JWT in `localStorage`, redirects to `/`     |
| 2   | Duplicate email rejection                 | Register again with the same email (case-insensitive)                     | Displays `409 CONFLICT` alert without crashing                                 |
| 3   | User login & wrong-password handling      | Sign in on `/login` with valid vs. invalid credentials                    | Valid login opens Dashboard; invalid password shows inline `401` error         |
| 4   | Protected route guard                     | Clear `localStorage` and visit `/monitors`                                | Redirects immediately to `/login`                                              |
| 5   | Create monitor                            | Click **+ Add Monitor**, enter name + `https://example.com`, submit       | Saves monitor in MongoDB and opens monitor detail page                         |
| 6   | Manual **"Check now"** (Healthy)          | Click **Check now** on a reachable endpoint                               | Toast shows latency (`ms`), badge becomes `Up`, check row & chart update       |
| 7   | Consecutive failures -> Auto-incident     | Configure failing status (e.g. expected `204`), run **Check now** 3x      | Status becomes `Down` and opens exactly 1 `Open` incident on the 3rd failure   |
| 8   | Recovery -> Auto-resolve incident         | Restore expected status `200`, run **Check now**                          | Monitor returns to `Up`; incident auto-resolves with timestamped recovery note |
| 9   | Pause & resume monitor                    | Click **Pause**, then **Resume**                                          | Status toggles to `Paused` (`isActive: false`) and back                        |
| 10  | Search, status filter & pagination        | Filter monitors on `/monitors` by search query, status, and sort          | Regex-escaped search and paginated results update cleanly                      |
| 11  | Latency analytics (`24h` / `7d` / `30d`)  | Switch range tabs on Monitor Detail                                       | Recharts line graph, Uptime %, Average, and `p95` cards recalculate            |
| 12  | Incident acknowledge, notes & resolve     | Acknowledge open incident, add investigation note, click **Resolve**      | State transitions `Open -> Acknowledged -> Resolved`; notes persist in MongoDB |
| 13  | Cascade delete monitor                    | Click **Delete** on a monitor and confirm modal                           | Deletes monitor plus all associated `Check` and `Incident` documents           |
| 14  | Per-user tenant isolation                 | Attempt to access User A's monitor ID while logged in as User B           | API returns `404 NOT_FOUND` (zero existence leakage)                           |
| 15  | SSRF protection (`ALLOW_PRIVATE_TARGETS`) | With `ALLOW_PRIVATE_TARGETS=false`, submit `http://169.254.169.254`       | Rejected with `400 SSRF_BLOCKED`                                               |
| 16  | Optional enhancements                     | Toggle Dark Mode, click **Export CSV**, open `/status/:userId` logged out | Theme persists, RFC 4180 CSV downloads, sanitized public status page renders   |

---

## 3. Real Bugs Identified and Fixed During Development

Only real defects encountered during implementation, testing, and live verification are recorded below:

- **BUG-001 — Populated `incident.monitor` serialized as `"[object Object]"` in Mongoose 8:** Mongoose 8 runs child `Monitor.toJSON()` (which renames `_id` -> `id` and deletes `_id`) before parent `Incident.toJSON()`. Checking `ret.monitor._id` fell into `ret.monitor.toString()`. Fixed in `server/src/models/Incident.js` by checking `!(ret.monitor instanceof mongoose.Types.ObjectId)` and covered in `incidents.test.js`.
- **BUG-002 — `normalizeHostname()` preserved spaces inside bracketed IPv6 literals:** `normalizeHostname('  [ ::1 ]  ')` trimmed before stripping `[` and `]`. Fixed in `server/src/utils/ssrfGuard.js` with a second `.trim()` and covered in `ssrfGuard.test.js`.
- **BUG-003 — Node 26 experimental `localStorage` shadowed `jsdom` in Vitest:** Running Vitest on Node 26 exposed an uninitialized global `localStorage` returning `undefined`. Fixed with a conditional in-memory `Storage` shim in `client/src/test/setup.js`.
- **BUG-004 — `node --watch` restarted Express mid-request on Windows & system proxy intercepted localhost probes:** Scoped the dev watcher to `node --watch-path=src src/server.js` and passed `proxy: false` for local targets in `checkerService.js` (covered in `checkerService.test.js`).
- **BUG-005 — Case-only filename collision (`authContext.js` vs `AuthContext.jsx`) broke Rollup on Windows NTFS:** Renamed context object modules to `authContextObject.js` and `themeContextObject.js` for cross-OS safety.
- **BUG-006 — CI test bootstrap without gitignored `server/.env`:** Added Jest `setupFiles` (`server/tests/helpers/env.js`) and `isTest` defaults in `server/src/config/env.js`, isolating `MONGODB_URI` to `mongodb-memory-server` so tests pass on clean CI runners and never touch live Atlas credentials.
- **BUG-007 — Local dev MongoDB fallback, Windows WiredTiger `fsync`, and duplicate SVG gradient IDs:** Added `localMongo.js` + `{ fsync: 1 }` before shutdown in `db.js` (strictly disabled in `production` and `test`) and switched `BrandLogo.jsx` to React `useId()` so responsive headers never collide on `<linearGradient id>`.

---

## 4. Known Limitations & Production Mitigations

1. **Stateful `node-cron` scheduler vs. Vercel Serverless execution:** The 1-minute `node-cron` loop runs inside stateful Node servers (`npm start` / `npm run dev`). On Vercel Serverless (`api/index.js`), functions spin down between HTTP requests, so probes execute on demand via **"Check now"** (for unattended 24/7 cron ticks, run `server` on a persistent Node worker/host or trigger via an external scheduler). Multi-replica stateful deployments would also require a distributed queue/lock (e.g., Redis + BullMQ).
2. **Single-region probing:** Health checks run from the server's region; multi-region quorum probing would prevent false positives from regional network blips.
3. **Webhook & log alerting only:** Supports Pino logs and an optional global Slack/Discord `ALERT_WEBHOOK_URL`, without per-user email/SMS/PagerDuty escalation or retry queues.
4. **JWT stored in `localStorage`:** Chosen for simplicity across split local dev origins (`:5173` -> `:5000`); enterprise deployments should use `httpOnly`, `Secure`, `SameSite` cookies with rotating refresh tokens.
5. **1-minute minimum check interval:** `node-cron` ticks once per minute (`1`, `5`, `10`, `30` min intervals; no sub-minute 10s checks).
6. **MongoDB Atlas M0 storage & TOCTOU DNS rebinding:** Free-tier 512 MB storage is bounded via the `Check` TTL index (`RETENTION_DAYS=30`). While `ssrfGuard.js` validates DNS records and every redirect hop, full DNS-rebinding immunity between lookup and socket connect would require pinning resolved IPs in a custom `http.Agent` `lookup` callback.
7. **In-memory rate limiting:** `express-rate-limit` counters live in process memory rather than a shared Redis store across serverless instances.
