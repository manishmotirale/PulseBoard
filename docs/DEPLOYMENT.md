# MERN Cloud Deployment Guide

PulseBoard is a pure **MERN stack** (**MongoDB, Express.js, React.js, Node.js**) application and can be deployed to free-tier managed cloud platforms in **two clean ways**:

1. **Option A — Split MERN Cloud Deployment:** **MongoDB Atlas** (Database) + **Render / Railway** (Node.js + Express.js API) + **Vercel / Netlify** (React.js SPA).
2. **Option B — Single-Service MERN Deployment:** **MongoDB Atlas** (Database) + **Render (`render.yaml`) / Railway** (single Node.js + Express.js service hosting both `/api` and the compiled React `client/dist` bundle via `SERVE_STATIC_CLIENT=true`).

---

## Security Checklist Before Public Deployment

- [ ] Set `NODE_ENV=production`
- [ ] Generate a strong random `JWT_SECRET` (32+ hex characters):
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- [ ] **Set `ALLOW_PRIVATE_TARGETS=false`** so users cannot probe cloud metadata (`169.254.169.254`) or private internal networks (SSRF protection)
- [ ] Restrict `CORS_ORIGINS` strictly to your deployed frontend domain (never `*`)
- [ ] Configure `ALERT_WEBHOOK_URL` if you want optional Slack/Discord incident notifications
- [ ] Never commit `.env` files to Git

---

## Option A: Split MERN Cloud Deployment (Atlas + Render + Vercel)

### 1. Database — MongoDB Atlas (M0 Free Tier)

- Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and create a database user.
- Allow network access from your backend service (or `0.0.0.0/0` for dynamic cloud egress IPs, protected by a strong database password).
- Copy the connection string: `mongodb+srv://<db-user>:<db-password>@cluster0.mongodb.net/pulseboard?retryWrites=true&w=majority`.

### 2. Backend (Node.js + Express.js) — Render or Railway

- **Root Directory:** repository root
- **Build Command:** `npm ci --workspace=@pulseboard/server`
- **Start Command:** `npm start --workspace=@pulseboard/server`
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
- _(Optional demo dataset seeding: run `SEED_BASE_API_URL=https://your-backend.onrender.com/api npm run seed` so seeded demo monitors point to your public HTTPS API.)_

### 3. Frontend (React.js + Vite) — Vercel or Netlify

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  ```env
  VITE_API_BASE_URL=https://your-backend.onrender.com/api
  ```
- **SPA Deep-Link Routing:** Pre-configured out of the box via [`client/vercel.json`](../client/vercel.json) (Vercel) and [`client/public/_redirects`](../client/public/_redirects) (Netlify / Cloudflare Pages / Render Static Sites) so refreshing `/monitors/:id`, `/incidents/:id`, or `/status/:userId` never 404s.

---

## Option B: Single-Service Full-Stack MERN Cloud (`render.yaml` / Railway)

To host both the React frontend and Express REST API on a **single** Node.js web service (same origin, zero CORS setup):

1. Connect `https://github.com/manishmotirale/frigga-project` on Render using [`render.yaml`](../render.yaml) (or create one Node web service on Railway):
   - **Build Command:** `npm ci && VITE_API_BASE_URL=/api npm run build`
   - **Start Command:** `npm start`
   - **Environment Variables:** `NODE_ENV=production`, `SERVE_STATIC_CLIENT=true`, `ALLOW_PRIVATE_TARGETS=false`, `MONGODB_URI=<atlas-uri>`, `JWT_SECRET=<32+-char-hex>`.
2. Express serves `/api/*` under rate-limiting and JWT middleware, serves fingerprinted Vite bundles from `client/dist/assets` with `immutable` caching, and routes browser SPA URLs to `client/dist/index.html`.

---

## Post-Deploy Verification Checklist

1. `GET https://<backend-or-app>/api/health` returns `200` with `data.db.isConnected === true`.
2. Open the deployed React app, register an account, create a monitor for `https://example.com`, click **Check now**, and confirm `Up` status, Recharts latency graph, and **Export CSV**.
3. Open `/status/<your-userId>` in an incognito browser tab to confirm the read-only public status page loads.
4. Confirm `POST /api/monitors` with `http://169.254.169.254/latest/meta-data/` is rejected with `400 SSRF_BLOCKED`.
