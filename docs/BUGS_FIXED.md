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
