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

async function ensureRunningStack(stackEnv) {
  if (process.env.E2E_BASE_URL) {
    return {
      baseUrl: process.env.E2E_BASE_URL.replace(/\/+$/, ''),
      cleanup: async () => {},
    };
  }

  if (
    (await isUrlReachable('http://localhost:5173')) &&
    (await isUrlReachable('http://localhost:5000/api/health'))
  ) {
    return { baseUrl: 'http://localhost:5173', cleanup: async () => {} };
  }

  process.stdout.write('[e2e] Starting isolated local PulseBoard stack...\n');
  const devChild = spawn(process.execPath, [path.join(ROOT_DIR, 'scripts', 'dev.js')], {
    cwd: ROOT_DIR,
    env: stackEnv,
    stdio: 'ignore',
  });

  await waitForUrl('http://localhost:5000/api/health');
  await waitForUrl('http://localhost:5173');

  return {
    baseUrl: 'http://localhost:5173',
    cleanup: async () => {
      stopProcessTree(devChild);
      await new Promise((r) => setTimeout(r, 500));
      fs.rmSync(path.join(ROOT_DIR, '.data'), { recursive: true, force: true });
    },
  };
}

async function runE2e() {
  const childEnv = configurePlaywrightBrowserPath({
    ...process.env,
    // Isolate E2E smoke runs to disposable local DB so live Atlas data is never polluted
    MONGODB_URI: process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/pulseboard_e2e',
  });
  const { baseUrl, cleanup } = await ensureRunningStack(childEnv);
  childEnv.E2E_BASE_URL = baseUrl;

  try {
    const playwrightCli = path.join(ROOT_DIR, 'node_modules', '@playwright', 'test', 'cli.js');
    const extraArgs = process.argv.slice(2);

    const result = spawnSync(process.execPath, [playwrightCli, 'test', ...extraArgs], {
      cwd: ROOT_DIR,
      env: childEnv,
      stdio: 'inherit',
    });

    return result.status ?? 1;
  } finally {
    await cleanup();
  }
}

runE2e()
  .then((code) => process.exit(code))
  .catch((err) => {
    process.stderr.write(`[e2e] Failed: ${err.stack || err}\n`);
    process.exit(1);
  });
