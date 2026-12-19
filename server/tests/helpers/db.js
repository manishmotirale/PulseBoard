process.env.NODE_ENV = 'test';
process.env.ALLOW_PRIVATE_TARGETS = 'true';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDb, disconnectDb } = require('../../src/config/db');

let mongod = null;

async function startTestDb() {
  mongod = await MongoMemoryServer.create();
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
    await mongod.stop();
    mongod = null;
  }
}

module.exports = {
  startTestDb,
  clearTestDb,
  stopTestDb,
};
