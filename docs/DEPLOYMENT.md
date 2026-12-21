# MERN Cloud Deployment Guide (Vercel + MongoDB Atlas)

PulseBoard is a pure **MERN stack** (**MongoDB, Express.js, React.js, Node.js**) application configured for full-stack deployment on **Vercel** with **MongoDB Atlas**.

---

## Pre-Deployment Security Checklist

- [ ] Provision a **MongoDB Atlas** M0 cluster and database user with a strong password
- [ ] Add `0.0.0.0/0` under Atlas **Network Access** so Vercel Serverless dynamic egress IPs can connect
- [ ] Use a 32+ byte (64-hex-character) cryptographic `JWT_SECRET`
- [ ] **Set `ALLOW_PRIVATE_TARGETS=false`** so SSRF protection blocks private IPs, localhost, and cloud metadata (`169.254.169.254`)
- [ ] Never commit `.env` credential files to Git (`*.env` is gitignored)

---

## Deploy Full-Stack MERN on Vercel (Recommended)

### 1. Push Repository to GitHub

```bash
git push origin main
```

### 2. Import Project in Vercel

1. Open [Vercel New Project](https://vercel.com/new) and import `https://github.com/manishmotirale/frigga-project`.
2. Keep **Root Directory** at `.` (default). Vercel automatically applies [`vercel.json`](../vercel.json):
   - **Install Command:** `npm install --include=dev`
   - **Build Command:** `npm run vercel-build` (builds the Vite React SPA into `client/dist`, defaulting `VITE_API_BASE_URL` to same-origin `/api`)
   - **Output Directory:** `client/dist`
   - **Serverless API Entry:** `/api/*` -> [`api/index.js`](../api/index.js) (reuses cached Mongoose connections across warm invocations and permits same-origin `*.vercel.app` requests automatically)
   - **SPA Deep-Link Routing:** `/monitors/:id`, `/incidents/:id`, `/status/:userId`, etc. -> `/index.html`

### 3. Configure Vercel Environment Variables

In **Project Settings -> Environment Variables**, click **Import `.env`** and select your local gitignored `atlas-credentials.env` (or add the variables manually):

| Variable                | Required | Value                                                                                                       |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`           | **Yes**  | `mongodb+srv://<db-user>:<db-password>@cluster0.ljot6pf.mongodb.net/pulseboard?retryWrites=true&w=majority` |
| `JWT_SECRET`            | **Yes**  | 64-character random hex secret                                                                              |
| `ALLOW_PRIVATE_TARGETS` | **Yes**  | `false`                                                                                                     |
| `FAILURE_THRESHOLD`     | Optional | `3` (default)                                                                                               |
| `RETENTION_DAYS`        | Optional | `30` (default)                                                                                              |
| `ALERT_WEBHOOK_URL`     | Optional | Slack or Discord incoming webhook URL                                                                       |

Click **Deploy**.

> **Note on Scheduled Probing:** Because Vercel Serverless Functions execute per HTTP request rather than running an always-on background daemon, monitors execute probes on demand via **"Check now"** (`POST /api/monitors/:id/check`). If you need unattended 24/7 1-minute `node-cron` background probing, run the stateful Express server (`npm start --workspace=server`) on a persistent Node host (e.g. Render or Railway) and set `VITE_API_BASE_URL` on Vercel to that backend's `/api` URL.

---

## Post-Deploy Verification

- **Live URL:** https://pulse-board-telemetry.vercel.app/

1. Visit `https://pulse-board-telemetry.vercel.app/api/health` and confirm HTTP `200` with `"db": { "state": "connected", "isConnected": true, "mode": "external" }`.
2. Open `https://pulse-board-telemetry.vercel.app/`, register an account on `/register`, create a monitor for `https://example.com`, click **Check now**, and verify `Up` status, Recharts latency graph, and **Export CSV**.
3. Open `https://pulse-board-telemetry.vercel.app/status/<your-userId>` in an incognito window to verify the read-only public status page.
4. Confirm creating a monitor targeting `http://169.254.169.254/latest/meta-data/` fails with `400 SSRF_BLOCKED`.

> **Troubleshooting `503 DATABASE_UNAVAILABLE`:** If `/api/health` returns `503`, open **MongoDB Atlas -> Security -> Network Access**, click **Add IP Address**, choose **Allow Access from Anywhere (`0.0.0.0/0`)**, wait ~30 seconds for status **Active**, and then retry. Vercel Serverless Functions use dynamic cloud IP addresses, so Atlas blocks connections if only your local PC IP is whitelisted.
