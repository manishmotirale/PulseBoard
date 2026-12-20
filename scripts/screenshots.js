const fs = require('node:fs');
const path = require('node:path');
const { configurePlaywrightBrowserPath, ensureRunningStack } = require('./stackHelper');

configurePlaywrightBrowserPath(process.env);

const { chromium } = require('@playwright/test');

const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@pulseboard.dev';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPassword123!';
const OUTPUT_DIR = path.resolve(__dirname, '../docs/screenshots');

async function captureScreenshots() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const { baseUrl, cleanup } = await ensureRunningStack('screenshots');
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
    await page.waitForTimeout(3800);

    // 2. Dashboard page
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'dashboard.png'), fullPage: true });
    process.stdout.write('[screenshots] Saved docs/screenshots/dashboard.png\n');

    // 3. Monitor detail page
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
