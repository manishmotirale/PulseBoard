# Known Limitations

PulseBoard is intentionally scoped for clarity, maintainability, and a timed internship technical assessment. Below are its real, known engineering limitations and how each would be addressed in a large-scale production deployment.

1. **Single-instance background scheduler (`node-cron`)**
   - _Limitation:_ The cron scheduler runs inside the Express Node.js process with an in-memory overlap guard (`isTickRunning`). If multiple API replicas are deployed behind a load balancer, every replica would run the same checks simultaneously.
   - _Mitigation in production:_ Extract the scheduler into a dedicated worker service backed by a distributed queue and lock (e.g., Redis + BullMQ or MongoDB lease-locking with `findOneAndUpdate`).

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

7. **Frontend bundle size**
   - _Limitation:_ `vite build` currently emits a single JS chunk (~843 kB minified / ~245 kB gzipped) because Recharts is statically imported into the main bundle.
   - _Mitigation in production:_ Split `MonitorDetailPage` (and Recharts) with `React.lazy()` and `Suspense` or Rollup `manualChunks`.

8. **Rate limiting uses in-memory store**
   - _Limitation:_ `express-rate-limit` keeps counters in process memory, which resets on restart and isn't shared across multiple server replicas. Production multi-replica deployments should use a Redis store.

9. **Local environment Docker pull & manual verification status**
   - _Limitation:_ During Phase 6 in this local development session, `docker compose config -q` passed and Docker Engine `29.10.2` was detected, but pulling the `mongo:7` base image from Docker Hub stalled on the local network. Full live Compose healthcheck verification and Playwright screenshots should be confirmed on a machine with unobstructed Docker Hub access (or via the included GitHub Actions `e2e-screenshots.yml` workflow).
