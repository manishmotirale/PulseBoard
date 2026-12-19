const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const siblingPlaywrightDir = path.resolve(rootDir, '..', '.pulseboard-runtime', 'ms-playwright');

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

async function runE2e() {
  const childEnv = { ...process.env };

  if (!childEnv.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(siblingPlaywrightDir)) {
    const entries = fs.readdirSync(siblingPlaywrightDir);
    if (entries.some((name) => name.startsWith('chromium'))) {
      childEnv.PLAYWRIGHT_BROWSERS_PATH = siblingPlaywrightDir;
    }
  }

  let devChild = null;

  try {
    if (!childEnv.E2E_BASE_URL) {
      if (await isUrlReachable('http://localhost:8080')) {
        childEnv.E2E_BASE_URL = 'http://localhost:8080';
      } else if (
        (await isUrlReachable('http://localhost:5173')) &&
        (await isUrlReachable('http://localhost:5000/api/health'))
      ) {
        childEnv.E2E_BASE_URL = 'http://localhost:5173';
      } else {
        process.stdout.write('[e2e] Starting local PulseBoard dev stack for E2E smoke test...\n');
        devChild = spawn(process.execPath, [path.join(rootDir, 'scripts', 'dev.js')], {
          cwd: rootDir,
          stdio: 'ignore',
        });
        await waitForUrl('http://localhost:5000/api/health');
        await waitForUrl('http://localhost:5173');
        childEnv.E2E_BASE_URL = 'http://localhost:5173';
      }
    }

    const playwrightCli = path.join(rootDir, 'node_modules', '@playwright', 'test', 'cli.js');
    const extraArgs = process.argv.slice(2);

    const result = spawnSync(process.execPath, [playwrightCli, 'test', ...extraArgs], {
      cwd: rootDir,
      env: childEnv,
      stdio: 'inherit',
    });

    return result.status ?? 1;
  } finally {
    if (devChild?.pid) {
      try {
        if (process.platform === 'win32') {
          spawnSync('taskkill', ['/PID', String(devChild.pid), '/T', '/F'], { stdio: 'ignore' });
        } else if (!devChild.killed) {
          devChild.kill('SIGINT');
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

runE2e()
  .then((code) => process.exit(code))
  .catch((err) => {
    process.stderr.write(`[e2e] Failed: ${err.stack || err}\n`);
    process.exit(1);
  });
