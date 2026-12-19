const { test, expect } = require('@playwright/test');

const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@pulseboard.dev';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPassword123!';

test('smoke: login -> create monitor -> see it on dashboard', async ({ page }) => {
  const uniqueName = `Smoke Monitor ${Date.now()}`;

  // 1. Login with seeded demo user
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /sign in to pulseboard/i })).toBeVisible();

  await page.getByLabel(/email address/i).fill(DEMO_EMAIL);
  await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();

  await expect(page.getByRole('heading', { name: /system overview/i })).toBeVisible();

  // 2. Create a new monitor pointing at the built-in flaky demo endpoint
  await page
    .getByRole('link', { name: /\+ add monitor/i })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /add new monitor/i })).toBeVisible();

  await page.getByLabel(/monitor name/i).fill(uniqueName);
  await page.getByLabel(/target url/i).fill('http://localhost:5000/api/demo/flaky?mode=up');
  await page.getByLabel(/tags/i).fill('smoke, e2e');
  await page.getByRole('button', { name: /create monitor/i }).click();

  // 3. Verify monitor detail page opened, trigger manual check, and confirm UP
  await expect(page.getByRole('heading', { name: uniqueName })).toBeVisible();
  await page.getByRole('button', { name: /check now/i }).click();
  await expect(page.getByTestId('status-badge-up').first()).toBeVisible();

  // 4. Navigate back to Dashboard and verify the new monitor appears
  await page.getByRole('link', { name: /^dashboard$/i }).click();
  await expect(page.getByRole('link', { name: uniqueName })).toBeVisible();
});
