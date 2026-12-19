const fs = require('node:fs');
const path = require('node:path');

const siblingPlaywrightDir = path.resolve(__dirname, '..', '.pulseboard-runtime', 'ms-playwright');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(siblingPlaywrightDir)) {
  const entries = fs.readdirSync(siblingPlaywrightDir);
  if (entries.some((name) => name.startsWith('chromium'))) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = siblingPlaywrightDir;
  }
}

const { defineConfig, devices } = require('@playwright/test');

const explicitBaseUrl = process.env.E2E_BASE_URL;
const baseURL = explicitBaseUrl || 'http://localhost:5173';

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 45000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  ...(explicitBaseUrl
    ? {}
    : {
        webServer: {
          command: 'npm run dev',
          url: 'http://localhost:5173',
          reuseExistingServer: !process.env.CI,
          timeout: 60000,
        },
      }),
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
