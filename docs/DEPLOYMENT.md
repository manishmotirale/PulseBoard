# Deployment Guide

PulseBoard can be deployed either as a **single-host Docker Compose stack** (recommended for VPS/EC2 demos) or as **split managed cloud services** (MongoDB Atlas + Render/Railway API + Vercel/Netlify frontend).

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
   git clone <your-public-repo-url> pulseboard
   cd pulseboard
   cp .env.example .env
   ```
2. Edit `.env` with strong production values (`JWT_SECRET`, `ALLOW_PRIVATE_TARGETS=false`, `CORS_ORIGINS=https://your-domain.com`).
3. Build and start all three containers (`mongo`, `server`, `client`):
   ```bash
   docker compose up --build -d --wait
   ```
4. Seed demo data (optional):
   ```bash
   docker compose exec server node scripts/seed.js
   ```
   _(Note: if `ALLOW_PRIVATE_TARGETS=false`, replace the seeded `localhost:5000/api/demo/flaky` URLs with your public API URL, e.g. `https://your-domain.com/api/demo/flaky?mode=up`.)_
5. Place a TLS-terminating reverse proxy (Caddy / Nginx + Certbot) in front of port `8080`.

---

## Option B: Split Cloud Deployment (Free-Tier Friendly)

### 1. Database — MongoDB Atlas (M0 Free Tier)

- Create a free M0 cluster and database user.
- Add your backend host's outbound IPs (or `0.0.0.0/0` for Render/Railway dynamic egress, protected by strong DB credentials).
- Copy the connection string: `mongodb+srv://<user>:<pass>@cluster.mongodb.net/pulseboard?retryWrites=true&w=majority`.

### 2. Backend — Render or Railway (Web Service / Docker)

- **Root Directory:** repo root (or build with `server/Dockerfile`).
- **Build Command (if Node service):** `npm ci --workspace=@pulseboard/server`
- **Start Command:** `npm start --workspace=@pulseboard/server`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  ```env
  NODE_ENV=production
  PORT=5000
  MONGODB_URI=<your-atlas-uri>
  JWT_SECRET=<32+-char-random-hex>
  JWT_EXPIRES_IN=7d
  CORS_ORIGINS=https://your-frontend.vercel.app
  FAILURE_THRESHOLD=3
  RETENTION_DAYS=30
  SCHEDULER_ENABLED=true
  SCHEDULER_CONCURRENCY=10
  ALLOW_PRIVATE_TARGETS=false
  ALERT_WEBHOOK_URL=
  ```

### 3. Frontend — Vercel or Netlify (Static Vite App)

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  ```env
  VITE_API_BASE_URL=https://your-backend.onrender.com/api
  ```
- **SPA Rewrite:** Add a rewrite routing all paths (`/*`) to `/index.html` (`200`) so refreshing `/monitors/:id` works.

---

## Post-Deploy Smoke Check

1. `GET https://<backend>/api/health` -> `200`, `data.db.isConnected === true`
2. Open `https://<frontend>`, register a user, add a public URL monitor (e.g. `https://example.com`), click **Check now**, and verify `Up` + latency chart populate.
3. Confirm `POST /api/monitors` rejects `http://169.254.169.254/latest/meta-data/` with `400 SSRF_BLOCKED`.
