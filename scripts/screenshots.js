const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const siblingPlaywrightDir = path.resolve(
  __dirname,
  '..',
  '..',
  '.pulseboard-runtime',
  'ms-playwright'
);
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(siblingPlaywrightDir)) {
  const entries = fs.readdirSync(siblingPlaywrightDir);
  if (entries.some((name) => name.startsWith('chromium'))) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = siblingPlaywrightDir;
  }
}

const { chromium } = require('@playwright/test');

const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@pulseboard.dev';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPassword123!';
const OUTPUT_DIR = path.resolve(__dirname, '../docs/screenshots');
const ROOT_DIR = path.resolve(__dirname, '..');

function isUrlReachable(targetUrl, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(targetUrl, (res) => {
      res.resume();
      resolve(Boolean(res.statusCode && res.statusCode < 500));
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function waitForUrl(targetUrl, maxWaitMs = 45000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (await isUrlReachable(targetUrl)) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timed out waiting for ${targetUrl} to become reachable`);
}

async function resolveTargetStack() {
  if (process.env.E2E_BASE_URL) {
    return {
      baseUrl: process.env.E2E_BASE_URL.replace(/\/+$/, ''),
      cleanup: async () => {},
    };
  }

  if (await isUrlReachable('http://localhost:5173')) {
    return { baseUrl: 'http://localhost:5173', cleanup: async () => {} };
  }

  if (await isUrlReachable('http://localhost:8080')) {
    return { baseUrl: 'http://localhost:8080', cleanup: async () => {} };
  }

  process.stdout.write('[screenshots] Starting local PulseBoard dev stack for capture...\n');
  const devChild = spawn(process.execPath, [path.join(ROOT_DIR, 'scripts', 'dev.js')], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
  });

  await waitForUrl('http://localhost:5000/api/health');
  await waitForUrl('http://localhost:5173');

  return {
    baseUrl: 'http://localhost:5173',
    cleanup: async () => {
      if (devChild.pid) {
        try {
          if (process.platform === 'win32') {
            spawnSync('taskkill', ['/PID', String(devChild.pid), '/T', '/F'], { stdio: 'ignore' });
          } else if (!devChild.killed) {
            devChild.kill('SIGINT');
          }
        } catch {
          // Ignore cleanup errors
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    },
  };
}

async function captureScreenshots() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const { baseUrl, cleanup } = await resolveTargetStack();
  let browser = null;

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    // 1. Login page
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'login.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/login.png\n');

    // Authenticate with seeded demo credentials
    await page.getByLabel(/email address/i).fill(DEMO_EMAIL);
    await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForSelector('text=System Overview', { timeout: 15000 });
    await page.waitForSelector('text=Monitored Endpoints', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3800); // allow welcome toast to clear cleanly

    // 2. Dashboard page (showing new BrandLogo & collapsible left Sidebar)
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'dashboard.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/dashboard.png\n');

    // 3. Monitor detail page (response-time chart + CSV export button)
    const monitorLink = page.getByRole('link', { name: /core billing api/i }).first();
    if (await monitorLink.isVisible()) {
      await monitorLink.click();
    } else {
      await page
        .getByRole('link', { name: /^details$/i })
        .first()
        .click();
    }
    await page.waitForSelector('text=Response Time', { timeout: 15000 });
    await page.waitForSelector('text=Recent Checks', { timeout: 15000 });
    await page.waitForSelector('.recharts-responsive-container', { timeout: 15000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'monitor-detail.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/monitor-detail.png\n');

    // 4. Incidents list page
    await page
      .getByRole('link', { name: /^incidents$/i })
      .first()
      .click();
    await page.waitForSelector('text=Track outages', { timeout: 15000 });
    await page.waitForSelector('text=Trigger Reason', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'incidents.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/incidents.png\n');

    // 5. Public Status Page in Dark Mode
    await page
      .getByRole('link', { name: /^status page$/i })
      .first()
      .click();
    await page.waitForSelector('text=Monitored Components', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    const darkToggle = page.getByRole('button', { name: /switch to dark mode/i }).first();
    if (await darkToggle.isVisible()) {
      await darkToggle.click();
      await page.waitForTimeout(350);
    }
    await page.screenshot({
      path: path.join(OUTPUT_DIR, 'public-status-dark.png'),
      fullPage: true,
    });
    process.stdout.write('[screenshots] Saved docs/screenshots/public-status-dark.png\n');
  } finally {
    if (browser) {
      await browser.close();
    }
    await cleanup();
  }
}

captureScreenshots().catch((err) => {
  process.stderr.write(`[screenshots] Failed: ${err.stack || err}\n`);
  process.exit(1);
});
