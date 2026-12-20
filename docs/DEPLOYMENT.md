# MERN Cloud Deployment Guide (Vercel + MongoDB Atlas)

PulseBoard is a pure **MERN stack** (**MongoDB, Express.js, React.js, Node.js**) application pre-configured for zero-friction deployment on **Vercel** with **MongoDB Atlas**.

You can deploy it in **two clean ways**:

1. **Option A (Recommended) — Full-Stack Vercel Deployment:** Import the repository root on **Vercel** (`vercel.json` builds the React SPA in `client/dist` and deploys the Node/Express REST API as a Vercel Serverless Function at `api/index.js`, backed by **MongoDB Atlas**).
2. **Option B — Split Vercel + Stateful Node Server:** Host the React SPA on **Vercel** (`client/vercel.json`) and run the stateful Node/Express process (`npm start`) on a persistent Node host (e.g. Render or Railway) when you want continuous 1-minute `node-cron` background ticks in addition to on-demand checks.

---

## Security Checklist Before Public Deployment

- [ ] Provision a **MongoDB Atlas** database user with a strong password
- [ ] Generate a strong random `JWT_SECRET` (32+ hex characters):
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- [ ] **Set `ALLOW_PRIVATE_TARGETS=false`** so users cannot probe cloud metadata (`169.254.169.254`) or private internal networks (SSRF protection)
- [ ] Never commit `.env` files to Git

---

## Option A (Recommended): Full-Stack MERN Deployment on Vercel

### 1. Database — MongoDB Atlas (M0 Free Tier)

1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and create a database user under **Database Access**.
2. Under **Network Access**, add `0.0.0.0/0` (required because Vercel Serverless Functions connect from dynamic cloud egress IPs; security is enforced by TLS + your Atlas user credentials).
3. Copy your connection string:
   ```text
   mongodb+srv://<db-user>:<db-password>@cluster0.mongodb.net/pulseboard?retryWrites=true&w=majority
   ```

### 2. Import Repository in Vercel

1. Push the repository to GitHub (`https://github.com/manishmotirale/frigga-project`).
2. In the [Vercel Dashboard](https://vercel.com/new), click **Add New... -> Project** and import the repository.
3. Leave **Root Directory** at the repository root (`.`). Vercel automatically reads [`vercel.json`](../vercel.json):
   - **Install Command:** `npm install --include=dev`
   - **Build Command:** `npm run build` (compiles the Vite React SPA into `client/dist`, defaulting `VITE_API_BASE_URL` to same-origin `/api`)
   - **Output Directory:** `client/dist`
   - **Serverless API Rewrite:** `/api/*` -> [`api/index.js`](../api/index.js) (caches the Mongoose connection and index sync across warm invocations and automatically permits same-origin `*.vercel.app` requests)
   - **SPA Deep-Link Rewrite:** `/monitors/:id`, `/incidents/:id`, `/status/:userId`, etc. -> `/index.html`

### 3. Add Vercel Environment Variables

In Vercel **Project Settings -> Environment Variables**, add:

| Variable                | Required | Value                                                                                               |
| ----------------------- | -------- | --------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`           | **Yes**  | `mongodb+srv://<db-user>:<db-password>@cluster0.mongodb.net/pulseboard?retryWrites=true&w=majority` |
| `JWT_SECRET`            | **Yes**  | 32+ random hex characters                                                                           |
| `ALLOW_PRIVATE_TARGETS` | **Yes**  | `false`                                                                                             |
| `FAILURE_THRESHOLD`     | Optional | `3` (default)                                                                                       |
| `RETENTION_DAYS`        | Optional | `30` (default)                                                                                      |
| `ALERT_WEBHOOK_URL`     | Optional | Slack or Discord incoming webhook URL                                                               |

Click **Deploy**.

> **Note on Background Checks on Vercel Serverless:** Because Vercel Serverless Functions execute on HTTP requests rather than running an always-on background process, `node-cron` does not tick between requests on Option A. Users can execute real-time HTTP probes at any time via **"Check now"** (`POST /api/monitors/:id/check`). For continuous unattended 1-minute `node-cron` probing, use Option B below.

---

## Option B: Split Deployment (Vercel Frontend + Persistent Node Backend)

If you want continuous 1-minute `node-cron` background checks running 24/7:

1. **Backend (Render / Railway + MongoDB Atlas):**
   - **Build Command:** `npm ci --workspace=@pulseboard/server`
   - **Start Command:** `npm start --workspace=@pulseboard/server`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:** `NODE_ENV=production`, `MONGODB_URI=<atlas-uri>`, `JWT_SECRET=<32+-char-hex>`, `CORS_ORIGINS=https://your-frontend.vercel.app`, `ALLOW_PRIVATE_TARGETS=false`, `SCHEDULER_ENABLED=true`.
2. **Frontend (Vercel):**
   - Set **Root Directory** to `client` (uses [`client/vercel.json`](../client/vercel.json) for SPA deep-link routing).
   - Set `VITE_API_BASE_URL=https://your-backend-host.example.com/api`.

---

## Post-Deploy Verification Checklist

1. Open `https://<your-project>.vercel.app/api/health` and confirm HTTP `200` with `data.db.isConnected === true`.
2. Open `https://<your-project>.vercel.app`, create a user account on `/register`, add a monitor for `https://example.com`, click **Check now**, and verify `Up` status, Recharts latency graph, and **Export CSV**.
3. Open `https://<your-project>.vercel.app/status/<your-userId>` in an incognito tab to confirm the read-only public status page loads without login.
4. Confirm creating a monitor with `http://169.254.169.254/latest/meta-data/` is rejected with `400 SSRF_BLOCKED`.
