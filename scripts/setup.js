const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const envOnly = process.argv.includes('--env-only');

if (!envOnly) {
  process.stdout.write('Installing workspace dependencies...\n');
  execSync('npm install', { stdio: 'inherit', cwd: rootDir });
}

const envTargets = ['.', 'server', 'client'];

for (const relDir of envTargets) {
  const examplePath = path.join(rootDir, relDir, '.env.example');
  const targetPath = path.join(rootDir, relDir, '.env');
  const label = relDir === '.' ? '.env' : `${relDir}/.env`;

  if (!fs.existsSync(examplePath)) {
    continue;
  }

  if (fs.existsSync(targetPath)) {
    process.stdout.write(`[setup] Kept existing ${label}\n`);
  } else {
    fs.copyFileSync(examplePath, targetPath);
    process.stdout.write(`[setup] Created ${label} from .env.example\n`);
  }
}
