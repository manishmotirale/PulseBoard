# Interview & Viva Notes — Explaining PulseBoard

Use these concise talking points to explain every design decision confidently without reading notes or relying on AI.

---

## 1. 30-Second Elevator Pitch

> "PulseBoard is a multi-tenant MERN uptime monitor and incident tracker. Users register HTTP/HTTPS endpoints, a `node-cron` scheduler probes due monitors concurrently with `p-limit` through an SSRF-protected Axios checker, consecutive failures crossing `FAILURE_THRESHOLD` auto-open exactly one active incident guarded by a MongoDB partial unique index, alerts fire to a Slack/Discord webhook and Pino log, recovery auto-resolves the incident, old checks auto-expire via a MongoDB TTL index, and a React + TanStack Query + Recharts dashboard polls live every 30 seconds."

---

## 2. Architecture Questions You Should Be Ready to Answer

### Q: Why did you separate `route -> controller -> service -> model`?

- **Routes** wire paths, auth, rate limiting, and Zod validation.
- **Controllers** only handle HTTP (`req`/`res`, status codes, JSON envelopes). Zero business logic.
- **Services** hold pure domain logic (no `req`/`res` objects), making them easy to unit-test and reuse from both Express controllers and the background scheduler (`monitorService.executeMonitorCheck`).
- **Models** define Mongoose schemas, transforms, and database indexes.

### Q: Why are `app.js` and `server.js` separate files?

- `app.js` builds the Express pipeline without calling `app.listen()`. `server.js` connects MongoDB, syncs indexes, starts the cron scheduler, opens the port, and handles `SIGINT`/`SIGTERM` graceful shutdown. That lets Supertest import `app.js` directly in tests with zero port conflicts or dangling cron timers.

### Q: How do you guarantee no duplicate active incidents even under race conditions?

- Checking `Incident.findOne({ status: 'open' })` before `Incident.create()` has a classic **check-then-act race condition** if a manual `"Check now"` and a scheduler tick hit the same monitor at the exact same millisecond.
- We enforce uniqueness at the **database level** with a MongoDB **partial unique index** on `{ monitor: 1 }` where `status: { $in: ['open', 'acknowledged'] }`. Resolved incidents don't block future outages, while a second concurrent active insert throws `E11000`, which `incidentService` catches cleanly without firing a duplicate alert.

### Q: What is SSRF and how does `ssrfGuard.js` defend against it?

- **Server-Side Request Forgery:** Users supply URLs that _our backend_ fetches. Without a guard, an attacker on AWS/GCP could monitor `http://169.254.169.254/latest/meta-data/` to steal IAM credentials or scan `http://127.0.0.1:27017`.
- **Our defenses:** Only `http:`/`https:` allowed; no embedded credentials; when `ALLOW_PRIVATE_TARGETS=false`, block `localhost`/`.internal`, RFC 1918 private IPv4 (`10/8`, `172.16/12`, `192.168/16`), link-local (`169.254/16`), IPv6 loopback/ULA/link-local, IPv4-mapped IPv6 (`::ffff:127.0.0.1`), DNS records resolving to private IPs, **and** redirect targets via Axios's `beforeRedirect` hook.
- **Why `ALLOW_PRIVATE_TARGETS=true` in dev?** So the app can monitor its own local `/api/demo/flaky` endpoint without external sites. In production it **must** be `false`.

### Q: Why does another user's monitor return `404` instead of `403`?

- Every database query includes `{ _id: id, owner: req.user.id }`. Returning `404` prevents attackers from enumerating valid monitor IDs belonging to other accounts.

### Q: How do you avoid N+1 queries on the dashboard / monitors list?

- `statsService.computeUptimeMapForMonitors()` runs a single MongoDB `$match` + `$group` aggregation across all monitor IDs on the current page instead of issuing 1 query per monitor.

### Q: How does automatic data cleanup work without a delete cron job?

- `Check.js` defines a MongoDB TTL index on `checkedAt` with `expireAfterSeconds: env.retentionDays * 86400`. On startup, `Check.ensureCheckRetentionIndex()` runs `collMod` if `RETENTION_DAYS` changed so existing deployments don't throw `IndexOptionsConflict`.

### Q: Why didn't you use `z.coerce.boolean()` in `env.js`?

- In JavaScript, `Boolean("false")` evaluates to `true`! Using `z.coerce.boolean()` would silently turn `ALLOW_PRIVATE_TARGETS=false` into `true` in production. We wrote an explicit `booleanString()` helper accepting only `'true' | 'false' | '1' | '0'`.

### Q: Explain how frontend `401` auto-logout avoids a circular import AND avoids login loops.

- `client.js` lives outside React, so it cannot call `useAuth()` or `useNavigate()`. Instead it clears `localStorage` and calls `notifyUnauthorized()` from `storage.js`. `AuthContext` subscribes once on mount, resets state, and clears TanStack Query cache; `ProtectedRoute` redirects to `/login`. And `client.js` skips this interceptor on `/auth/login` and `/auth/register` so wrong passwords show an inline error instead of flashing a logout.

### Q: Tell me about real bugs you ran into and fixed.

- **BUG-001 (Mongoose 8 recursive `toJSON`):** Populated `incident.monitor` serialized as `"[object Object]"` because `Monitor.toJSON()` ran first and deleted `_id`. Fixed by checking `!(ret.monitor instanceof mongoose.Types.ObjectId)`.
- **BUG-002 (`ssrfGuard` whitespace edge case):** `normalizeHostname('  [ ::1 ]  ')` left spaces inside the brackets because `.trim()` ran before stripping `[` and `]`. Caught immediately by `ssrfGuard.test.js` and fixed with a second `.trim()`.
- **BUG-003 (Node 26 vs `jsdom` `localStorage`):** Running Vitest on Node 26 shadowed `jsdom`'s `window.localStorage` with `undefined`. Fixed cleanly with a conditional in-memory `Storage` shim in `client/src/test/setup.js`.
- **BUG-004 (`node --watch` + proxy on local probes):** `node --watch` watched `node_modules/` and restarted mid-request; scoped to `--watch-path=src` and added `proxy: false` for local/private checks in `checkerService.js`.
- **BUG-005 (Windows case collision on `authContext.js`):** Extracted context object to `authContextObject.js` to avoid NTFS collision with `AuthContext.jsx`.
- **BUG-006 (CI missing `.env`):** Added Jest `setupFiles` (`tests/helpers/env.js`) and `isTest` fallback so `ALLOW_PRIVATE_TARGETS=true` loads before `app.js` in CI.
- **BUG-007 (Docker `husky` & nested `server/node_modules`):** Added `--ignore-scripts` to Docker `npm ci` and copied `/app/server/node_modules` (`p-limit`) into the runtime image.
- **BUG-008 (Local dev MongoDB fallback, WiredTiger `fsync`, & SVG `useId()`):** Added an embedded persistent WiredTiger fallback in `.data/mongodb` (dev-only) with `{ fsync: 1 }` before shutdown so seeded incidents survive `mongod` exit on Windows, and switched `BrandLogo.jsx` to React `useId()` so responsive headers never collide on SVG gradient IDs.

### Q: How would you scale PulseBoard for 10,000 users?

- Move the scheduler out of the Express process into stateless worker pods pulling jobs from **Redis + BullMQ**.
- Switch rate limiting from in-memory to Redis.
- Deploy multi-region check probes and alert on quorum failure.
- Store auth tokens in `httpOnly` secure cookies + refresh token rotation.
- Downsample/archive old `Check` documents into hourly rollup collections instead of storing every raw check indefinitely.

---

## 3. Quick Numbers to Remember

- **Backend tests:** `8 / 8` suites, `70 / 70` tests, **`95.28%` service statement coverage** (`95.69%` lines).
- **Frontend tests:** `6 / 6` suites, `20 / 20` tests (Vitest + RTL + MSW).
- **Rate limits:** `100 req / 15m` general API, `10 req / 15m` auth endpoints.
- **Scheduler concurrency:** `p-limit(10)`, `1m` cron tick, `1.5s` jitter tolerance, `isTickRunning` overlap guard.
- **Live dashboard polling:** `30s` (`LIVE_POLL_INTERVAL_MS = 30000`).
