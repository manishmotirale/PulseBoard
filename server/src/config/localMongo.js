const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { logger } = require('../utils/logger');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const DEFAULT_PERSISTENT_DB_DIR = path.join(REPO_ROOT, '.data', 'mongodb');
const DEFAULT_LOCAL_BINARIES_DIR = path.join(REPO_ROOT, '.data', 'mongodb-binaries');
const SIBLING_RUNTIME_BINARIES_DIR = path.resolve(
  REPO_ROOT,
  '..',
  '.pulseboard-runtime',
  'mongodb-binaries'
);

let embeddedServer = null;
let embeddedPersistent = false;

/**
 * Inspects candidate cache directories for an already-downloaded `mongod` binary so local
 * tests and development servers start instantaneously without redundant downloads.
 *
 * @returns {{ downloadDir?: string, version?: string }}
 */
function resolveMongoBinaryOptions() {
  const explicitVersion = process.env.MONGOMS_VERSION;
  const explicitDir = process.env.MONGOMS_DOWNLOAD_DIR;

  const candidateDirs = [
    explicitDir,
    SIBLING_RUNTIME_BINARIES_DIR,
    DEFAULT_LOCAL_BINARIES_DIR,
    path.join(os.homedir(), '.cache', 'mongodb-binaries'),
  ].filter(Boolean);

  for (const dir of candidateDirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      const entries = fs.readdirSync(dir);
      const mongodFile = entries.find((name) => /^mongod/i.test(name));
      if (mongodFile) {
        const versionMatch = mongodFile.match(/(\d+\.\d+\.\d+)/);
        return {
          downloadDir: dir,
          version: explicitVersion || (versionMatch ? versionMatch[1] : undefined),
        };
      }
    } catch {
      // Ignore unreadable candidate cache paths and continue scanning
    }
  }

  if (explicitDir) {
    return {
      downloadDir: explicitDir,
      ...(explicitVersion ? { version: explicitVersion } : {}),
    };
  }

  // On CI let mongodb-memory-server use its standard OS cache; locally keep downloads inside .data/
  if (process.env.CI) {
    return explicitVersion ? { version: explicitVersion } : {};
  }

  fs.mkdirSync(DEFAULT_LOCAL_BINARIES_DIR, { recursive: true });
  return {
    downloadDir: DEFAULT_LOCAL_BINARIES_DIR,
    ...(explicitVersion ? { version: explicitVersion } : {}),
  };
}

/**
 * Checks whether a MongoDB connection URI targets localhost / 127.0.0.1.
 *
 * @param {string} uri
 * @returns {boolean}
 */
function isLocalMongoUri(uri) {
  return /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(String(uri || '').trim());
}

/**
 * Extracts the database name from a standard MongoDB URI (defaults to 'pulseboard').
 *
 * @param {string} uri
 * @returns {string}
 */
function extractDbName(uri) {
  try {
    const parsed = new URL(uri);
    const name = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    return name || 'pulseboard';
  } catch {
    return 'pulseboard';
  }
}

/**
 * Starts a local embedded MongoDB server (backed by WiredTiger persistence in `.data/mongodb`)
 * when local `mongod` / Docker is not running during development.
 *
 * @param {string} targetUri
 * @returns {Promise<string>} Reachable MongoDB connection URI
 */
async function startEmbeddedMongo(targetUri) {
  if (embeddedServer) {
    return embeddedServer.getUri(extractDbName(targetUri));
  }

  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = require('mongodb-memory-server'));
  } catch {
    throw new Error(
      'Local MongoDB is not running on 127.0.0.1:27017 and mongodb-memory-server is not installed.'
    );
  }

  const dbName = extractDbName(targetUri);
  const binary = resolveMongoBinaryOptions();

  try {
    fs.mkdirSync(DEFAULT_PERSISTENT_DB_DIR, { recursive: true });
    embeddedServer = await MongoMemoryServer.create({
      binary,
      instance: {
        ip: '127.0.0.1',
        port: 27017,
        dbName,
        dbPath: DEFAULT_PERSISTENT_DB_DIR,
        storageEngine: 'wiredTiger',
      },
    });
    embeddedPersistent = true;
  } catch (err) {
    logger.warn(
      { reason: err?.message },
      'Persistent port-27017 embedded MongoDB busy; falling back to dynamic local port'
    );
    const fallbackTmpDir = path.join(REPO_ROOT, '.data', 'mongodb-ephemeral');
    fs.mkdirSync(fallbackTmpDir, { recursive: true });
    embeddedServer = await MongoMemoryServer.create({
      binary,
      instance: {
        ip: '127.0.0.1',
        dbName,
      },
    });
    embeddedPersistent = false;
  }

  const resolvedUri = embeddedServer.getUri(dbName);
  logger.info(
    {
      uri: resolvedUri,
      persistent: embeddedPersistent,
      dbPath: embeddedPersistent ? DEFAULT_PERSISTENT_DB_DIR : 'in-memory',
    },
    'Started embedded local MongoDB server for development'
  );

  return resolvedUri;
}

/**
 * Stops the embedded development MongoDB server if active, preserving `.data/mongodb` files.
 *
 * @returns {Promise<void>}
 */
async function stopEmbeddedMongo() {
  if (!embeddedServer) return;
  const serverToStop = embeddedServer;
  const preserveData = embeddedPersistent;
  embeddedServer = null;
  embeddedPersistent = false;

  await serverToStop.stop({ doCleanup: !preserveData, force: false });
}

/**
 * Returns true when the current process started an embedded local MongoDB fallback.
 *
 * @returns {boolean}
 */
function isEmbeddedMongoActive() {
  return Boolean(embeddedServer);
}

module.exports = {
  REPO_ROOT,
  resolveMongoBinaryOptions,
  isLocalMongoUri,
  extractDbName,
  startEmbeddedMongo,
  stopEmbeddedMongo,
  isEmbeddedMongoActive,
};
