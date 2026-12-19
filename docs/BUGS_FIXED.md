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
- **How Verified:** Re-ran the Phase 3 Supertest + `mongodb-memory-server` verification suite confirming `GET /api/incidents` and `GET /api/dashboard/summary` return `{ id, name, url, status, method, intervalMinutes }` on populated `incident.monitor`.
- **Test Added:** Regression assertion pinned for `server/tests/integration/incidents.test.js` (Phase 5 automated test suite).
