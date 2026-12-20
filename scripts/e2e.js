const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT_DIR, configurePlaywrightBrowserPath, ensureRunningStack } = require('./stackHelper');

async function runE2e() {
  const childEnv = configurePlaywrightBrowserPath({ ...process.env });
  const { baseUrl, cleanup } = await ensureRunningStack('e2e');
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
