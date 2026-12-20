const { test, expect } = require('@playwright/test');

test('smoke: register -> create monitor -> run check -> see on dashboard', async ({ page }) => {
  const suffix = Date.now();
  const uniqueEmail = `e2e-${suffix}@example.com`;
  const uniqueName = `Health Monitor ${suffix}`;

  // 1. Register a fresh user on a clean database (zero pre-seeded dummy data)
  await page.goto('/register');
  await expect(
    page.getByRole('heading', { name: /create your pulseboard account/i })
  ).toBeVisible();

  await page.getByLabel(/full name/i).fill('Smoke Engineer');
  await page.getByLabel(/email address/i).fill(uniqueEmail);
  await page.getByLabel(/password/i).fill('Password123!');
  await page.getByRole('button', { name: /create account/i }).click();

  await expect(page.getByRole('heading', { name: /system overview/i })).toBeVisible();

  // 2. Create a new monitor pointing at the live /api/health endpoint
  await page
    .getByRole('link', { name: /\+ add monitor/i })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /add new monitor/i })).toBeVisible();

  await page.getByLabel(/monitor name/i).fill(uniqueName);
  await page.getByLabel(/target url/i).fill('http://localhost:5000/api/health');
  await page.getByLabel(/tags/i).fill('production, health');
  await page.getByRole('button', { name: /create monitor/i }).click();

  // 3. Verify monitor detail page opened, trigger manual check, and confirm UP
  await expect(page.getByRole('heading', { name: uniqueName })).toBeVisible();
  await page.getByRole('button', { name: /check now/i }).click();
  await expect(page.getByTestId('status-badge-up').first()).toBeVisible();

  // 4. Navigate back to Dashboard and verify the new monitor appears
  await page.getByRole('link', { name: /^dashboard$/i }).click();
  await expect(page.getByRole('link', { name: uniqueName })).toBeVisible();
});
