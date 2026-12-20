# PulseBoard Testing Guide & Verification Report

## 1. Automated Test Summary

### Backend (`server/` — Jest + Supertest + `mongodb-memory-server`)

Run: `npm run test:coverage --workspace=server`

- **Suites:** `8 / 8` passed (`71 / 71` tests)
- **Overall Coverage (targeted modules):** `91.61%` statements | `95.00%` functions | `91.73%` lines
- **Services Coverage (`server/src/services/`):** **`95.28%` statements | `98.33%` functions | `95.69%` lines** (exceeds 80% target)
  - `alertService.js`: `100%` stmts / `100%` lines
  - `authService.js`: `96.66%` stmts / `96.66%` lines
  - `checkerService.js`: `95.45%` stmts / `95.45%` lines
  - `incidentService.js`: `87.34%` stmts / `87.34%` lines
  - `monitorService.js`: `98.19%` stmts / `98.19%` lines
  - `statsService.js`: `96.63%` stmts / `98.19%` lines
  - `ssrfGuard.js`: `94.00%` stmts / `94.18%` lines
  - `errorHandler.js`: `100%` stmts / `100%` lines

### Frontend (`client/` — Vitest + React Testing Library + MSW)

Run: `npm run test:client`

- **Suites:** `6 / 6` passed (`20 / 20` tests)

- `src/test/StatusBadge.test.jsx` — all 7 status variants (`up`, `down`, `paused`, `unknown`, `open`, `acknowledged`, `resolved`)
- `src/test/ProtectedRoute.test.jsx` — redirects unauthenticated users to `/login`; renders protected outlet when authenticated
- `src/test/LoginPage.test.jsx` — inline validation errors + server `401` alert display
- `src/test/MonitorForm.test.jsx` — URL protocol validation, tag normalization, numeric coercion, backend `422` field error mapping
- `src/test/DashboardPage.test.jsx` — MSW mocked loading, empty, `500` error, and populated states
- `src/test/SidebarAndStatus.test.jsx` — custom `BrandLogo`, collapsible telemetry `Sidebar`, live `/api/health` badge, Dark Mode toggle, and unauthenticated `PublicStatusPage`

### End-to-End Smoke Test (Playwright)

Run: `npm run test:e2e`

- **Smoke Test (`e2e/smoke.spec.js`):** `1 / 1` passed (`login -> create monitor -> check now -> see it on dashboard`) — verified locally against live stack and green in GitHub Actions **`E2E Smoke Test & Screenshots`** (`docker compose up --build -d --wait` + `seed.js`).

---

## 2. Manual Testing Matrix

> **Note:** `Actual` and `Pass/Fail` columns are intentionally left blank until **you** execute each workflow manually and confirm the result.

| #   | Scenario                                  | Steps                                                                   | Expected Result                                                                  | Actual               | Pass/Fail |
| --- | ----------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------- | --------- |
| 1   | User registration                         | Open `/register`, enter valid name/email/password, submit               | Redirects to `/`, creates account, JWT stored in `localStorage`                  | _Pending user check_ | _Pending_ |
| 2   | Duplicate email registration              | Try registering the same email again                                    | Inline error banner showing account already exists (`409`)                       | _Pending user check_ | _Pending_ |
| 3   | Login & demo fill                         | Open `/login`, click **Use demo**, submit                               | Logs in as `demo@pulseboard.dev` and loads seeded dashboard                      | _Pending user check_ | _Pending_ |
| 4   | Wrong password login                      | Enter valid email + wrong password                                      | Inline error alert (`401`); no redirect loop or logout flash                     | _Pending user check_ | _Pending_ |
| 5   | Protected route guard                     | Clear `localStorage` and visit `/monitors`                              | Redirects immediately to `/login`                                                | _Pending user check_ | _Pending_ |
| 6   | Create monitor                            | Click **+ Add Monitor**, fill name + `/api/demo/flaky?mode=up`, submit  | Redirects to monitor detail page with status `Pending`                           | _Pending user check_ | _Pending_ |
| 7   | Manual "Check now" (UP)                   | Click **Check now** on the UP monitor                                   | Toast shows latency (`ms`), status badge updates to `Up`, check row appears      | _Pending user check_ | _Pending_ |
| 8   | Manual "Check now" (DOWN) & auto-incident | Edit monitor to `?mode=down`, run **Check now** 3 times                 | After 3rd failure, status is `Down` and 1 `Open` incident is created             | _Pending user check_ | _Pending_ |
| 9   | Auto-resolve incident on recovery         | Edit monitor back to `?mode=up`, click **Check now**                    | Monitor becomes `Up`; incident auto-transitions to `Resolved` with timeline note | _Pending user check_ | _Pending_ |
| 10  | Pause & resume monitor                    | Click **Pause**, then **Resume** on monitor detail page                 | Status toggles to `Paused` and back to previous active state                     | _Pending user check_ | _Pending_ |
| 11  | Search, filter & pagination               | On `/monitors`, search text, filter by `Down`, change sort              | Table updates cleanly; clearing resets list                                      | _Pending user check_ | _Pending_ |
| 12  | Response-time chart ranges                | On monitor detail, switch tabs `Last 24h`, `Last 7d`, `Last 30d`        | Recharts line chart and Uptime / Avg / p95 cards update                          | _Pending user check_ | _Pending_ |
| 13  | Incident acknowledge, note & resolve      | Open an incident, click **Acknowledge**, post a note, click **Resolve** | Status updates `Open` -> `Acknowledged` -> `Resolved`; note persists on reload   | _Pending user check_ | _Pending_ |
| 14  | Delete monitor (cascade)                  | Click **Delete** on monitor detail, confirm modal                       | Monitor disappears; its checks and incidents are deleted from DB                 | _Pending user check_ | _Pending_ |
| 15  | Tenant isolation                          | Register a 2nd user; try opening user 1's monitor ID in browser         | Shows error state (`404 Not Found`), zero data leaked                            | _Pending user check_ | _Pending_ |
| 16  | SSRF guard in production mode             | Set `ALLOW_PRIVATE_TARGETS=false`, try adding `http://127.0.0.1:5000`   | API rejects with `400 SSRF_BLOCKED` and form shows error                         | _Pending user check_ | _Pending_ |
| 17  | Mobile responsive sidebar drawer          | Resize browser to `< 768px` and click mobile sidebar drawer button      | Slide-over sidebar links, theme switch, and Log out render cleanly               | _Pending user check_ | _Pending_ |
| 18  | 404 page                                  | Navigate to `/nonexistent-route` while logged in                        | Renders 404 page with **Back to Dashboard** link                                 | _Pending user check_ | _Pending_ |
| 19  | Light / Dark mode switcher                | Click **Dark mode / Light mode** in sidebar or auth header              | Theme switches immediately and persists across page reloads                      | _Pending user check_ | _Pending_ |
| 20  | Export historical checks CSV              | Open monitor detail and click **Export CSV (24h)**                      | Browser downloads `<monitor>-checks-24h.csv` with valid RFC 4180 columns         | _Pending user check_ | _Pending_ |
| 21  | Public read-only status page              | Open `/status/<userId>` in an incognito window (logged out)             | Displays live workspace status banner, 24h metrics, services, and incidents      | _Pending user check_ | _Pending_ |
