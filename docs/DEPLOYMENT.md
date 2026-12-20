# Deployment Guide

PulseBoard is production-ready and supports **three clean deployment topologies**:

1. **Option A — Single-Host Docker Compose** (`mongo` + `server` + `client` Nginx reverse proxy) for VPS / EC2 / DigitalOcean Droplets.
2. **Option B — Split Managed Cloud** (`MongoDB Atlas` + `Render/Railway` API + `Vercel/Netlify` React SPA, with zero-config SPA routing via `client/vercel.json` and `client/public/_redirects`).
3. **Option C — Single-Service Full-Stack Cloud** (`MongoDB Atlas` + 1-click `render.yaml` Blueprint or Railway web service serving both `/api` and the built React SPA from Express via `SERVE_STATIC_CLIENT=true`).

---

## Security Checklist Before Any Public Deployment

- [ ] Set `NODE_ENV=production`
- [ ] Generate a strong random `JWT_SECRET` (32+ characters):
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- [ ] **Set `ALLOW_PRIVATE_TARGETS=false`** so users cannot probe cloud metadata (`169.254.169.254`) or internal VPC services (SSRF protection)
- [ ] Restrict `CORS_ORIGINS` strictly to your deployed frontend URL(s) (no `*`)
- [ ] Configure `ALERT_WEBHOOK_URL` if you want Slack/Discord incident notifications
- [ ] Do **not** commit `.env` files to Git

---

## Option A: Single-Host Docker Compose (VPS / EC2)

1. Clone the repository and create your root `.env`:
   ```bash
   git clone https://github.com/manishmotirale/frigga-project.git pulseboard
   cd pulseboard
   cp .env.example .env
   ```
2. Edit `.env` with strong production values (`JWT_SECRET`, `ALLOW_PRIVATE_TARGETS=false`, `CORS_ORIGINS=https://your-domain.com`).
3. Build and start all three containers (`mongo`, `server`, `client` with healthchecks):
   ```bash
   docker compose up --build -d --wait
   ```
4. Seed demo data (optional):
   ```bash
   docker compose exec -e SEED_BASE_API_URL=https://your-domain.com/api server node scripts/seed.js
   ```
5. Place a TLS-terminating reverse proxy (Caddy / Nginx + Certbot) in front of port `8080`.

---

## Option B: Split Managed Cloud (Atlas + Render/Railway + Vercel/Netlify)

### 1. Database — MongoDB Atlas (M0 Free Tier)

- Create a free M0 cluster and database user.
- Add your backend host's outbound IPs (or `0.0.0.0/0` for dynamic cloud egress, protected by strong DB credentials).
- Copy your connection string (`mongodb+srv://...`).

### 2. Backend — Render or Railway (Web Service / Docker)

- **Root Directory:** repository root (or deploy via `server/Dockerfile`).
- **Build Command (Node runtime):** `npm ci --workspace=@pulseboard/server` _(safe: root `prepare` skips Husky automatically when devDependencies are omitted)_
- **Start Command:** `npm start --workspace=@pulseboard/server` (or `npm start`)
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  ```env
  NODE_ENV=production
  PORT=5000
  MONGODB_URI=mongodb+srv://<db-user>:<db-password>@cluster0.mongodb.net/pulseboard?retryWrites=true&w=majority
  JWT_SECRET=<32+-char-random-hex>
  JWT_EXPIRES_IN=7d
  CORS_ORIGINS=https://your-frontend.vercel.app
  FAILURE_THRESHOLD=3
  RETENTION_DAYS=30
  SCHEDULER_ENABLED=true
  SCHEDULER_CONCURRENCY=10
  ALLOW_PRIVATE_TARGETS=false
  SERVE_STATIC_CLIENT=false
  ALERT_WEBHOOK_URL=
  ```
- _(Optional demo seeding on cloud: run `SEED_BASE_API_URL=https://your-backend.onrender.com/api npm run seed` so seeded monitors target your public HTTPS URL.)_

### 3. Frontend — Vercel or Netlify (Static Vite App)

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  ```env
  VITE_API_BASE_URL=https://your-backend.onrender.com/api
  ```
- **Zero-Config SPA Routing:** Included out of the box via [`client/vercel.json`](../client/vercel.json) (Vercel) and [`client/public/_redirects`](../client/public/_redirects) (Netlify / Cloudflare Pages / Render Static Sites), so refreshing `/monitors/:id`, `/incidents/:id`, or `/status/:userId` works immediately.

---

## Option C: One-Click Single-Service Full-Stack Cloud (`render.yaml` / Railway)

If you prefer hosting both the React SPA and Express REST API on **one** cloud service (same origin, zero CORS friction):

1. Connect `https://github.com/manishmotirale/frigga-project` as a **Blueprint** on Render (reads [`render.yaml`](../render.yaml) automatically) or create a single Node service on Railway:
   - **Build Command:** `npm ci && VITE_API_BASE_URL=/api npm run build`
   - **Start Command:** `npm start`
   - **Environment Variables:** `NODE_ENV=production`, `SERVE_STATIC_CLIENT=true`, `ALLOW_PRIVATE_TARGETS=false`, `MONGODB_URI=<atlas-uri>`, `JWT_SECRET=<32+-char-hex>`.
2. Express automatically serves fingerprinted Vite assets from `client/dist/assets` with `immutable` cache headers, serves `/api/*` under rate-limiting and auth middleware, and routes browser SPA deep links to `client/dist/index.html`.

---

## Post-Deploy Smoke Check

1. `GET https://<your-app>/api/health` -> `200`, `data.db.isConnected === true`
2. Open `https://<your-app>`, register a user, add a public URL monitor (e.g. `https://example.com`), click **Check now**, and verify `Up` + latency chart + **Export CSV** work.
3. Open `https://<your-app>/status/<your-userId>` in an incognito window to verify the public read-only status page.
4. Confirm `POST /api/monitors` rejects `http://169.254.169.254/latest/meta-data/` with `400 SSRF_BLOCKED`.
