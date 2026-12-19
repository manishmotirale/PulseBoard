const mongoose = require('mongoose');
const { env } = require('./env');
const { logger } = require('../utils/logger');

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'MongoDB connection error');
  });

  mongoose.connection.on('disconnected', () => {
    if (!env.isTest) {
      logger.warn('MongoDB disconnected');
    }
  });
}

/**
 * Connects Mongoose to MongoDB.
 *
 * @param {string} [uri=env.mongodbUri]
 * @returns {Promise<typeof mongoose>}
 */
async function connectDb(uri = env.mongodbUri) {
  registerConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  logger.info('Connected to MongoDB');
  return mongoose;
}

/**
 * Gracefully closes the active MongoDB connection.
 *
 * @returns {Promise<void>}
 */
async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}

/**
 * Returns the human-readable Mongoose readyState label and numeric code.
 */
function getDbState() {
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    state: READY_STATE_LABELS[readyState] || 'unknown',
    isConnected: readyState === 1,
  };
}

module.exports = {
  connectDb,
  disconnectDb,
  getDbState,
};
