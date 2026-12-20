# Known Limitations

PulseBoard is intentionally scoped for clarity, maintainability, and a timed internship technical assessment. Below are its real, known engineering limitations and how each would be addressed in a large-scale production deployment.

1. **Single-instance / stateful background scheduler (`node-cron`)**
   - _Limitation:_ The 1-minute `node-cron` scheduler runs inside the stateful Node.js server process (`server/src/server.js`) with an in-memory overlap guard (`isTickRunning`). When deployed to Vercel Serverless Functions (`api/index.js`), functions execute per HTTP request and spin down when idle, so checks run on-demand via **"Check now"** rather than via an always-on in-process timer; conversely, if multiple stateful Node replicas were deployed behind a load balancer, every replica would run the same checks.
   - _Mitigation in production:_ Extract scheduled probing into a dedicated worker service backed by a distributed queue and lease lock (e.g., Redis + BullMQ or MongoDB `findOneAndUpdate` leases), or trigger checks from an external cron runner.

2. **Single check location (no multi-region probing)**
   - _Limitation:_ All health checks originate from the single host/region running the server. A regional network blip could trigger a false-positive outage even if the target is reachable elsewhere.
   - _Mitigation in production:_ Deploy lightweight probe agents across multiple regions and open incidents only on quorum failure (e.g., 2 of 3 regions down).

3. **Alerts support webhooks and logs only (no email/SMS/PagerDuty escalation)**
   - _Limitation:_ Incident alerts write structured Pino logs and POST JSON payloads to a single optional global `ALERT_WEBHOOK_URL` (Slack/Discord-compatible). There are no per-user webhook URLs, email notifications, retry backoff queues, or escalation policies.
   - _Mitigation in production:_ Add a per-monitor `alertChannels` collection with encrypted webhook secrets, SMTP/SES email delivery, and exponential-backoff retries.

4. **JWT stored in `localStorage`**
   - _Limitation:_ The React SPA stores the Bearer JWT in `localStorage` for simplicity across cross-origin local dev (`5173` -> `5000`). Any XSS vulnerability would allow JavaScript to read the token.
   - _Mitigation in production:_ Issue short-lived access tokens + rotating refresh tokens stored in `httpOnly`, `Secure`, `SameSite=Lax` cookies, paired with a strict Content Security Policy.

5. **Minute-level check granularity**
   - _Limitation:_ Because `node-cron` ticks once per minute (`* * * * *`), the smallest supported check interval is `1 minute` (no 10s or 30s sub-minute checks).

6. **Database & DNS-rebinding edge cases**
   - _Limitation:_ Free-tier MongoDB Atlas clusters (`M0`, 512 MB) limit raw `Check` history volume; the TTL retention index (`RETENTION_DAYS`, default `30`) mitigates storage growth, though MongoDB's TTL background thread runs roughly every 60 seconds rather than instantaneously. Additionally, while `ssrfGuard.js` resolves DNS and checks every redirect hop, a sophisticated TOCTOU DNS-rebinding attack between DNS check and socket connect would require pinning the resolved IP inside a custom Node `http.Agent` `lookup` hook.

7. **Route-level lazy loading vs. vendor chunk splitting**
   - _Limitation:_ `client/vite.config.js` splits third-party bundles into cacheable vendor chunks (`react-vendor`, `charts-vendor`, `forms-vendor`, and `index`, all `< 400 kB` minified with zero Vite warnings), but page routes are still eagerly imported rather than dynamically lazy-loaded per route.
   - _Mitigation in production:_ Wrap heavy analytics routes (`MonitorDetailPage`) in `React.lazy()` + `<Suspense>` so initial login/dashboard loads skip downloading `charts-vendor` until a monitor chart is opened.

8. **Rate limiting uses in-memory store**
   - _Limitation:_ `express-rate-limit` keeps counters in process memory, which resets on restart and isn't shared across multiple server replicas. Production multi-replica deployments should use a Redis store.

9. **Embedded local dev MongoDB fallback is strictly for single-developer local convenience**
   - _Limitation:_ When `NODE_ENV=development` and no local `mongod` service is listening on `127.0.0.1:27017`, PulseBoard boots an embedded WiredTiger MongoDB instance stored in `.data/mongodb` so local setup works out of the box. Production deployments strictly disable this fallback and connect to MongoDB Atlas or a dedicated MongoDB server.
