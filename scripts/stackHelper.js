const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const SIBLING_PLAYWRIGHT_DIR = path.resolve(ROOT_DIR, '..', '.pulseboard-runtime', 'ms-playwright');

function configurePlaywrightBrowserPath(targetEnv = process.env) {
  if (!targetEnv.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(SIBLING_PLAYWRIGHT_DIR)) {
    const entries = fs.readdirSync(SIBLING_PLAYWRIGHT_DIR);
    if (entries.some((name) => name.startsWith('chromium'))) {
      targetEnv.PLAYWRIGHT_BROWSERS_PATH = SIBLING_PLAYWRIGHT_DIR;
    }
  }
  return targetEnv;
}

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

function stopProcessTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else if (!child.killed) {
      child.kill('SIGINT');
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function ensureRunningStack(label = 'stack') {
  if (process.env.E2E_BASE_URL) {
    return {
      baseUrl: process.env.E2E_BASE_URL.replace(/\/+$/, ''),
      cleanup: async () => {},
    };
  }

  if (await isUrlReachable('http://localhost:8080')) {
    return { baseUrl: 'http://localhost:8080', cleanup: async () => {} };
  }

  if (
    (await isUrlReachable('http://localhost:5173')) &&
    (await isUrlReachable('http://localhost:5000/api/health'))
  ) {
    return { baseUrl: 'http://localhost:5173', cleanup: async () => {} };
  }

  process.stdout.write(`[${label}] Starting local PulseBoard dev stack...\n`);
  const devChild = spawn(process.execPath, [path.join(ROOT_DIR, 'scripts', 'dev.js')], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
  });

  await waitForUrl('http://localhost:5000/api/health');
  await waitForUrl('http://localhost:5173');

  return {
    baseUrl: 'http://localhost:5173',
    cleanup: async () => {
      stopProcessTree(devChild);
      await new Promise((r) => setTimeout(r, 500));
    },
  };
}

module.exports = {
  ROOT_DIR,
  configurePlaywrightBrowserPath,
  ensureRunningStack,
};
