const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.E2E_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@pulseboard.dev';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPassword123!';
const OUTPUT_DIR = path.resolve(__dirname, '../docs/screenshots');

async function captureScreenshots() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  try {
    // 1. Login page
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'login.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/login.png\n');

    // Authenticate with seeded demo credentials
    await page.getByLabel(/email address/i).fill(DEMO_EMAIL);
    await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForSelector('text=System Overview', { timeout: 15000 });
    await page.waitForSelector('text=Monitored Endpoints', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    // Wait briefly for initial login toast to clear so header & dashboard are unobstructed
    await page.waitForTimeout(3800);

    // 2. Dashboard page
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'dashboard.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/dashboard.png\n');

    // 3. Monitor detail page (open first seeded monitor with rich 7-day chart)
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
    await page.waitForTimeout(700); // allow Recharts SVG layout to settle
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
  } finally {
    await browser.close();
  }
}

captureScreenshots().catch((err) => {
  process.stderr.write(`[screenshots] Failed: ${err.stack || err}\n`);
  process.exit(1);
});
