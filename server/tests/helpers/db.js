process.env.NODE_ENV = 'test';
process.env.ALLOW_PRIVATE_TARGETS = 'true';

const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDb, disconnectDb } = require('../../src/config/db');
const { REPO_ROOT, resolveMongoBinaryOptions } = require('../../src/config/localMongo');

let mongod = null;
let currentDbPath = null;

async function startTestDb() {
  const binary = resolveMongoBinaryOptions();
  const baseTmpDir = path.join(REPO_ROOT, '.data', 'test-tmp');
  fs.mkdirSync(baseTmpDir, { recursive: true });
  currentDbPath = fs.mkdtempSync(path.join(baseTmpDir, 'jest-mongo-'));

  mongod = await MongoMemoryServer.create({
    binary,
    instance: {
      ip: '127.0.0.1',
      dbPath: currentDbPath,
    },
  });
  await connectDb(mongod.getUri());
}

async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function stopTestDb() {
  await disconnectDb();
  if (mongod) {
    await mongod.stop({ doCleanup: true });
    mongod = null;
  }
  if (currentDbPath) {
    fs.rmSync(currentDbPath, { recursive: true, force: true });
    currentDbPath = null;
  }
}

module.exports = {
  startTestDb,
  clearTestDb,
  stopTestDb,
};
